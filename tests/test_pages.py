import http.server
import json
import tempfile
import threading
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from build_pages import ASSETS, EDITIONS, PAGES, build
from server import Handler


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        for name, value in attrs:
            if name in {"href", "src"}:
                self.urls.append(value)


class PagesExportTests(unittest.TestCase):
    def test_export_is_mock_only_and_links_stay_inside_repository(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            for page in (edition + page for edition in EDITIONS.values() for page in PAGES.values()):
                text = (output / page).read_text(encoding="utf-8")
                self.assertIn('data-mode="mock-only"', text)
                self.assertIn("connect-src 'none'", text)
                parser = Links()
                parser.feed(text)
                base = f"https://example.github.io/iq-anatomy/{page}"
                for link in parser.urls:
                    resolved = urlsplit(urljoin(base, link))
                    if resolved.netloc != "example.github.io":
                        continue
                    self.assertTrue(resolved.path.startswith("/iq-anatomy/"), link)
                    local = resolved.path.removeprefix("/iq-anatomy/")
                    if not local or local.endswith("/"):
                        local += "index.html"
                    self.assertTrue((output / local).is_file(), link)
            self.assertNotIn("url(/", (output / "atlas.css").read_text(encoding="utf-8"))

    def test_export_contains_only_public_assets_and_rebuilds_identically(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            before = {path.relative_to(output).as_posix(): path.read_bytes()
                      for path in output.rglob("*") if path.is_file()}
            pages = {edition + page for edition in EDITIONS.values() for page in PAGES.values()}
            self.assertEqual(set(before), pages | set(ASSETS) | {".nojekyll"})
            build(output)
            after = {path.relative_to(output).as_posix(): path.read_bytes()
                     for path in output.rglob("*") if path.is_file()}
            self.assertEqual(before, after)

    def test_editions_share_assets_and_switch_to_the_same_chapter(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            for edition, directory in EDITIONS.items():
                for page in PAGES.values():
                    base = f"https://example.github.io/iq-anatomy/{directory}{page}"
                    parser = Links()
                    parser.feed((output / directory / page).read_text(encoding="utf-8"))
                    html = next(attrs for tag, attrs in parser.tags if tag == "html")
                    self.assertEqual(html["data-edition"], edition)
                    switch = next(attrs for tag, attrs in parser.tags
                                  if tag == "a" and attrs.get("class") == "edition-link")
                    other = "classic" if edition == "modern" else "modern"
                    self.assertEqual(urljoin(base, switch["href"]),
                                     f"https://example.github.io/iq-anatomy/{EDITIONS[other]}{page.removesuffix('index.html')}")
                    for tag, attrs in parser.tags:
                        if tag == "script" or (tag == "link" and attrs.get("rel") == "stylesheet"):
                            asset = attrs.get("src") or attrs["href"]
                            self.assertEqual(urlsplit(urljoin(base, asset)).path,
                                             f"/iq-anatomy/{asset.split('/')[-1]}")
                    styles = [attrs["href"] for tag, attrs in parser.tags
                              if tag == "link" and attrs.get("rel") == "stylesheet"]
                    self.assertEqual(any(style.endswith("modern.css") for style in styles), edition == "modern")
                    chapters = [attrs["href"] for tag, attrs in parser.tags
                                if tag == "a" and attrs.get("data-turn")]
                    for chapter in chapters:
                        self.assertTrue(urlsplit(urljoin(base, chapter)).path.startswith(
                            f"/iq-anatomy/{directory}"))
            classic = (output / "index.html").read_text(encoding="utf-8")
            modern = (output / "modern" / "index.html").read_text(encoding="utf-8")
            for text in [classic, modern]:
                self.assertIn("modern-cover.svg", text)
                self.assertNotIn("gray923.png", text)
                self.assertIn("A practical guide to Microsoft IQ", text)
                self.assertNotIn("Three chapters", text)
                self.assertNotIn('class="imprint"', text)
                self.assertEqual(text.count('class="toc-no"'), 5)
                self.assertNotIn('href="./workiq/#discover"', text)
                self.assertNotIn('href="../modern/workiq/#discover"', text)

    def test_plugin_chapter_has_its_own_route_and_shared_runtime(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            for directory in EDITIONS.values():
                plugins = (output / directory / "plugins" / "index.html").read_text(encoding="utf-8")
                workiq = (output / directory / "workiq" / "index.html").read_text(encoding="utf-8")
                self.assertIn('data-chapter="plugins"', plugins)
                self.assertIn('data-folio="102" data-figure="51"', plugins)
                self.assertIn("<h1 class=\"title\" tabindex=\"-1\">Business Plugins</h1>", plugins)
                self.assertIn('src="../../workiq.js"' if directory else 'src="../workiq.js"', plugins)
                for guide in ("dev-structure", "dev-plugins", "dev-skills"):
                    self.assertIn(f'id="{guide}"', plugins)
                    self.assertNotIn(f'id="{guide}"', workiq)

    def test_web_iq_chapter_follows_work_iq(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            for directory in EDITIONS.values():
                webiq = (output / directory / "webiq" / "index.html").read_text(encoding="utf-8")
                self.assertIn('data-folio="84" data-figure="42"', webiq)
                self.assertIn('src="../../webiq.js"' if directory else 'src="../webiq.js"', webiq)
                index = (output / directory / "index.html").read_text(encoding="utf-8")
                self.assertLess(index.index("workiq/"), index.index("webiq/"))
                self.assertLess(index.index("webiq/"), index.index("plugins/"))

    def test_unexpected_output_is_not_published_or_deleted(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            private = output / "config.local.json"
            private.write_text("private configuration", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "unexpected files"):
                build(output)
            self.assertEqual(private.read_text(encoding="utf-8"), "private configuration")

    def test_local_editions_allow_live_transport_but_still_require_the_launcher(self):
        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler) as helper:
            helper.host = f"127.0.0.1:{helper.server_port}"
            helper.origin = f"http://{helper.host}"
            helper.key = "test-launcher-key"
            helper.chapters = {}
            thread = threading.Thread(target=helper.serve_forever, daemon=True)
            thread.start()
            try:
                for edition, directory in EDITIONS.items():
                    for page in PAGES.values():
                        url = f"{helper.origin}/{directory}{page.removesuffix('index.html')}"
                        with urlopen(url) as response:
                            text = response.read().decode("utf-8")
                            self.assertIn(f'data-edition="{edition}"', text)
                            self.assertNotIn('data-mode="mock-only"', text)
                            self.assertNotIn('http-equiv="Content-Security-Policy"', text)
                            self.assertIn("connect-src 'self'", response.headers["Content-Security-Policy"])
                with urlopen(f"{helper.origin}/modern.css") as response:
                    self.assertIn("text/css", response.headers["Content-Type"])
                url = f"{helper.origin}/api/config"
                headers = {"Content-Type": "application/json", "Origin": helper.origin}
                with self.assertRaises(HTTPError) as denied:
                    urlopen(Request(url, data=b"{}", headers=headers))
                self.assertEqual(denied.exception.code, 403)
                denied.exception.close()
                headers["X-Explorer-Key"] = helper.key
                with urlopen(Request(url, data=b"{}", headers=headers)) as response:
                    self.assertEqual(json.load(response), {"fabric": None, "foundry": False, "workiq": None,
                                                           "webiq": None, "microsoftiq": None})
            finally:
                helper.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
