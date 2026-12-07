# Working on IQ Anatomy

Start with [README.md](README.md) to run the book and [requirements.md](requirements.md) for the chapter contracts. Treat this folder as the whole project: the book must still open after it is moved, with just Python and no configuration.

- Edit chapter pages and plates in `web/fabric.*`, `web/foundry.*` or `web/workiq.*`. Shared navigation, figures and page turns live in `web/series.js`; the book's theme lives in `web/atlas.css`. Keep one concept per spread. If a plate count changes, update the index contents, folios and figure offsets together.
- Keep each product's live calls in its matching Python module. `wire.py` handles shared transport and redaction; `server.py` serves an explicit allowlist. Register new public assets there rather than serving the directory.
- Keep live actions read-only and user-delegated. Real mode shows the service's evidence or error, never a canned answer. Mock mode uses only authored local fixtures in `web/mock.js`, without authentication or service requests; never fall back between modes. Use only a designated demo browser profile for Work IQ. Do not copy tokens, private launchers, local profiles or live responses into examples.
- After moving the folder, run the [clean-copy acceptance check](requirements.md#acceptance-checks-for-a-new-repository) before configuring any service. Offline browsing is not evidence that a live integration works.
