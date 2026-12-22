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
    "plugins.html": "plugins/index.html",
    "webiq.html": "webiq/index.html",
}
ASSETS = (
    "atlas.css", "series.js", "mock.js", "fabric.js", "foundry.js",
    "workiq.js", "webiq.js", "gray923.png", "paper.svg", "modern.css", "modern-cover.svg",
)
EDITIONS = {"classic": "", "modern": "modern/"}
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; "
    "img-src 'self'; connect-src 'none'; object-src 'none'; "
    "base-uri 'none'; form-action 'none'; frame-src 'none'"
)


def render_page(source, edition="classic", mock_only=False):
    folder = EDITIONS[edition]
    destination = folder + PAGES[source]
    text = (WEB / source).read_text(encoding="utf-8")
    if '<html lang="en"' not in text or "<head>" not in text:
        raise ValueError(f"Unsupported page structure: {source}")
    prefix = "../" * destination.count("/") or "./"
    text = re.sub(
        r'\b(href|src)="/([^"]*)"',
        lambda match: f'{match[1]}="{prefix}'
        f'{"" if match[2] in ASSETS else folder}{match[2]}"', text)
    mode = ' data-mode="mock-only"' if mock_only else ""
    text = text.replace('<html lang="en"',
                        f'<html lang="en"{mode} data-edition="{edition}"', 1)
    if mock_only:
        text = text.replace("<head>", '<head>\n  <meta http-equiv="Content-Security-Policy" '
                            f'content="{CSP}">', 1)
    other = "classic" if edition == "modern" else "modern"
    chapter = PAGES[source].removesuffix("index.html")
    switch = f'<a class="edition-link" href="{prefix}{EDITIONS[other]}{chapter}">{other.title()} edition</a>'
    text = text.replace("</header>", switch + "</header>", 1)
    if edition == "modern":
        text = text.replace("</head>", f'  <link rel="stylesheet" href="{prefix}modern.css">\n</head>', 1)
        if source == "index.html":
            text = text.replace('class="engraving"', 'class="engraving modern-cover"', 1)
    return text


def build(output=ROOT / "dist"):
    output = Path(output)
    expected = {edition + page for edition in EDITIONS.values() for page in PAGES.values()}
    expected |= set(ASSETS) | {".nojekyll"}
    if output.is_symlink():
        raise ValueError("Static output must not be a symbolic link.")
    if output.exists():
        if any(path.is_symlink() for path in output.rglob("*")):
            raise ValueError("Static output must not contain symbolic links.")
        existing = {path.relative_to(output).as_posix()
                    for path in output.rglob("*") if path.is_file()}
        if existing - expected:
            raise ValueError("Static output contains unexpected files; use a clean dist folder.")

    for edition, folder in EDITIONS.items():
        for source, destination in PAGES.items():
            text = render_page(source, edition, mock_only=True)
            page = output / folder / destination
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text(text, encoding="utf-8")
    for name in ASSETS:
        (output / name).write_bytes((WEB / name).read_bytes())
    (output / ".nojekyll").write_text("", encoding="utf-8")
    return output


if __name__ == "__main__":
    print(f"Mock-only static book: {build()}")
