"""Serve IQ Anatomy locally. Cloud requests run only when the presenter chooses a live action."""

import argparse
import hmac
import http.server
import json
import os
from pathlib import Path
import secrets
import sys
import webbrowser

from build_pages import EDITIONS, PAGES as BOOK_PAGES, render_page
from fabric import Fabric
from foundry import Knowledge
from microsoftiq import MicrosoftIQ
from webiq import WebIQ
from wire import Problem, SignIn, safe
from workiq import WorkIQ

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
PAGES = {"/" + folder + destination.removesuffix("index.html"): (source, edition)
         for edition, folder in EDITIONS.items() for source, destination in BOOK_PAGES.items()}
ASSETS = {"atlas.css": "text/css", "series.js": "text/javascript", "fabric.js": "text/javascript",
          "foundry.js": "text/javascript", "workiq.js": "text/javascript", "webiq.js": "text/javascript",
          "mock.js": "text/javascript", "gray923.png": "image/png",
          "paper.svg": "image/svg+xml", "modern-cover.svg": "image/svg+xml", "modern.css": "text/css"}
LAUNCHER = ROOT / "Open IQ Anatomy.html"
CHAPTERS = (("fabric", Fabric), ("foundry", Knowledge), ("workiq", WorkIQ), ("webiq", WebIQ), ("microsoftiq", MicrosoftIQ))


def chapters(path):
    conf = json.loads(path.read_text(encoding="utf-8-sig")) if path is not None else {}
    if not isinstance(conf, dict) or conf.keys() - {name for name, _ in CHAPTERS}:
        raise Problem("Use a JSON object with fabric, foundry, workiq, webiq and/or microsoftiq sections, as in config.example.json.")
    auth = SignIn()
    return {name: cls(conf[name], auth) for name, cls in CHAPTERS if name in conf}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; "
                         "img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)

    def json(self, status, data):
        self.reply(status, "application/json; charset=utf-8", json.dumps(data).encode())

    def do_GET(self):
        if self.headers.get("Host") != self.server.host:
            return self.json(403, {"error": "Local access only."})
        if self.path in PAGES:
            return self.reply(200, "text/html; charset=utf-8", render_page(*PAGES[self.path]).encode("utf-8"))
        elif self.path.startswith("/") and self.path[1:] in ASSETS:
            name = self.path[1:]
            mime = ASSETS[name]
        else:
            return self.json(404, {"error": "Not found."})
        self.reply(200, mime, (WEB / name).read_bytes())

    def do_POST(self):
        if (self.headers.get("Host") != self.server.host or self.headers.get("Origin") != self.server.origin or
                not hmac.compare_digest(self.headers.get("X-Explorer-Key", "").encode(), self.server.key.encode())):
            return self.json(403, {"error": "Open the private IQ Anatomy launcher on this computer."})
        if self.headers.get_content_type() != "application/json":
            return self.json(415, {"error": "Expected JSON."})
        trace = []
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 16384:
                raise Problem("Invalid request length.")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise Problem("Expected a JSON object.")
            if self.path == "/api/config":
                fabric, workiq, webiq, iq = (self.server.chapters.get(k) for k in ("fabric", "workiq", "webiq", "microsoftiq"))
                return self.json(200, {"fabric": fabric.targets if fabric else None, "foundry": "foundry" in self.server.chapters,
                                       "workiq": workiq.public if workiq else None,
                                       "webiq": webiq.public if webiq else None,
                                       "microsoftiq": iq.public if iq else None})
            parts = self.path.split("/")
            if len(parts) != 4 or parts[1] != "api" or parts[2] not in dict(CHAPTERS):
                return self.json(404, {"error": "Unknown API path."})
            chapter = self.server.chapters.get(parts[2])
            if chapter is None:
                raise Problem("Configure this chapter in config.local.json and restart the helper.")
            result = chapter.run(trace, parts[3], data) or {}
        except (Problem, ValueError) as error:
            return self.json(400, {"error": safe(str(error)), "exchanges": trace})
        except (KeyError, TypeError, AttributeError) as error:
            return self.json(502, {"error": f"Unexpected service response ({type(error).__name__}).", "exchanges": trace})
        self.json(200, {**result, "exchanges": trace})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, help="Local target configuration (default: adjacent config.local.json)")
    parser.add_argument("--port", type=int, default=8767)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--edition", choices=EDITIONS, default="classic", help="Edition opened by the private launcher")
    args = parser.parse_args()
    default = ROOT / "config.local.json"
    targets = chapters(args.config if args.config is not None else default if default.exists() else None)
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.chapters, server.key = targets, secrets.token_urlsafe(32)
        server.host = f"127.0.0.1:{server.server_port}"
        server.origin = "http://" + server.host
        url = server.origin + "/" + EDITIONS[args.edition] + "#" + server.key
        fd = os.open(LAUNCHER, os.O_CREAT | os.O_WRONLY | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write('<!doctype html><meta name="referrer" content="no-referrer"><title>Open IQ Anatomy</title>'
                    f'<meta http-equiv="refresh" content="0;url={url}"><a href="{url}">Open IQ Anatomy</a>')
        print(f"IQ Anatomy: {server.origin} | private launcher: {LAUNCHER}", flush=True)
        if not args.no_browser:
            workiq = targets.get("workiq")
            if workiq:
                # Keep the atlas in the same demo browser profile that Work IQ signs in with.
                workiq.auth.open(LAUNCHER.as_uri())
            else:
                webbrowser.open(LAUNCHER.as_uri())
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            return


if __name__ == "__main__":
    try:
        main()
    except (Problem, ValueError, OSError) as exc:
        sys.exit(f"IQ Anatomy: {exc}")
