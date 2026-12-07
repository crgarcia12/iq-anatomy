import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from build_pages import ASSETS, PAGES, build


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in {"href", "src"}:
                self.urls.append(value)


class PagesExportTests(unittest.TestCase):
    def test_export_is_mock_only_and_links_stay_inside_repository(self):
        with tempfile.TemporaryDirectory() as folder:
            output = build(Path(folder) / "site")
            for page in PAGES.values():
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
            self.assertEqual(set(before), set(PAGES.values()) | set(ASSETS) | {".nojekyll"})
            build(output)
            after = {path.relative_to(output).as_posix(): path.read_bytes()
                     for path in output.rglob("*") if path.is_file()}
            self.assertEqual(before, after)

    def test_unexpected_output_is_not_published_or_deleted(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            private = output / "config.local.json"
            private.write_text("private configuration", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "unexpected files"):
                build(output)
            self.assertEqual(private.read_text(encoding="utf-8"), "private configuration")


if __name__ == "__main__":
    unittest.main()
