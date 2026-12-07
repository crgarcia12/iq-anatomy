"""Export only the public, mock-only book for static hosting."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
PAGES = {
    "index.html": "index.html",
    "fabric.html": "fabric/index.html",
    "foundry.html": "foundry/index.html",
    "workiq.html": "workiq/index.html",
}
ASSETS = (
    "atlas.css", "series.js", "mock.js", "fabric.js", "foundry.js",
    "workiq.js", "gray923.png", "paper.svg",
)
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; "
    "img-src 'self'; connect-src 'none'; object-src 'none'; "
    "base-uri 'none'; form-action 'none'; frame-src 'none'"
)


def build(output=ROOT / "dist"):
    output = Path(output)
    expected = set(PAGES.values()) | set(ASSETS) | {".nojekyll"}
    if output.is_symlink():
        raise ValueError("Static output must not be a symbolic link.")
    if output.exists():
        if any(path.is_symlink() for path in output.rglob("*")):
            raise ValueError("Static output must not contain symbolic links.")
        existing = {path.relative_to(output).as_posix()
                    for path in output.rglob("*") if path.is_file()}
        if existing - expected:
            raise ValueError("Static output contains unexpected files; use a clean dist folder.")

    for source, destination in PAGES.items():
        text = (WEB / source).read_text(encoding="utf-8")
        if '<html lang="en">' not in text or "<head>" not in text:
            raise ValueError(f"Unsupported page structure: {source}")
        prefix = "../" if "/" in destination else "./"
        text = re.sub(r'\b(href|src)="/([^"]*)"',
                      lambda match: f'{match[1]}="{prefix}{match[2]}"', text)
        text = text.replace('<html lang="en">', '<html lang="en" data-mode="mock-only">', 1)
        text = text.replace("<head>", '<head>\n  <meta http-equiv="Content-Security-Policy" '
                            f'content="{CSP}">', 1)
        page = output / destination
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(text, encoding="utf-8")
    for name in ASSETS:
        (output / name).write_bytes((WEB / name).read_bytes())
    (output / ".nojekyll").write_text("", encoding="utf-8")
    return output


if __name__ == "__main__":
    print(f"Mock-only static book: {build()}")
