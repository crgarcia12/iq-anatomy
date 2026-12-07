# IQ Anatomy

IQ Anatomy is an interactive book for developers presenting Fabric IQ, Foundry IQ and Work IQ. Each spread explains one concept on the left and lets the presenter inspect the corresponding request and result on the right. The book, its illustrations and its developer guides work offline; live results come from the reader's configured services.

The **Real / Mock** selector applies to all chapters and persists across navigation and reloads. **Real** is the default and uses configured services. **Mock** runs every plate with authored local responses, identities, targets and request/response traces, without configuration, sign-in or API calls. Mock traces are marked as not sent. Switching modes reloads the page and clears results and page state so the two modes never mix. Questions without matching local evidence return no mock results; they never trigger a live request.

## Open the book

### GitHub Pages (mock only)

The published book runs entirely in the browser. Mock mode is locked on: no
configuration, private launcher, sign-in, backend, or API calls are used.
All three chapters keep their authored answers and request/response traces.

Build the static site from the repository root:

```shell
python build_pages.py
```

Only the public book assets are exported to `dist`; local configuration, keys,
data packages, and Python backends are excluded. Links work beneath a GitHub
Pages repository path. The exported pages also block API connections with CSP.

In repository **Settings > Pages**, select **GitHub Actions** as the publishing
source. The **Publish mock book** workflow publishes changes to `main`, or can
be run manually. For a local preview, run `python -m http.server 8767 --directory dist`
and open `http://localhost:8767`.

### Local book (Real / Mock)

From this folder, with Python 3.10 or later:

```shell
python server.py --no-browser
```

Open the generated **Open IQ Anatomy.html** in your demo browser profile. It opens the local server at `http://127.0.0.1:8767` and authorizes that tab to run live actions. Reopen the launcher after each restart. Use `--port 0` if the default port is busy; stop with Ctrl+C. There is no package install or build step.

## Connect a chapter (optional)

Copy [config.example.json](config.example.json) to `config.local.json`, keep only the chapters you want, replace their placeholders and restart. Without this file you can still turn pages and read all three guides.

| Chapter | What you need for live actions |
| --- | --- |
| Fabric IQ | An Azure CLI **user** sign-in in the intended subscription, an active Fabric capacity, and physical workspace and bound ontology item IDs. |
| Foundry IQ | An Azure CLI **user** sign-in with access to the configured Azure AI Search knowledge base and sources. The entity graph plates additionally need a graph-enabled Blob source and its knowledge base. |
| Work IQ | A licensed Microsoft 365 Copilot demo user, tenant consent for `WorkIQAgent.Ask`, and a browser executable and profile dedicated to that demo tenant. Work IQ signs in separately from Azure CLI. |

These are existing services: moving the book does not move or provision them. The [Press 7 sample](samples/press7/) contains the two source documents and their JSON-LD ontology. Only the two `.txt` files are documents to index; the JSON-LD defines the graph schema.

Work IQ's **Plugins** and **Plugin query** pages use Caldova's commercial property underwriting case: a coastal warehouse storing lithium batteries, with company-specific appetite, approvals, evidence, and deductible rules. The [underwriting package](data/caldova-underwriting/) contains eight policies, import scripts, fifteen query checks, and business-plugin instructions. The earlier [HR package](data/caldova-hr/) remains separate.

The pages inspect business plugin discovery and an explicit, direct Foundry knowledge query, including sent and received JSON. Enable `caldova-underwriting` with a `workiq.plugin_knowledge_bases` entry containing its `service` and `name`. These queries use a separate Azure CLI user sign-in, not a Work IQ answer. Publishing a knowledge base does not publish an IQ plugin: register the new reference in Microsoft IQ before testing real discovery. The book never substitutes the HR reference for a missing underwriting plugin.

## Move it to another repository

The folder can be the new repository root or a subdirectory. Keep the root Python files, [web/](web/), [samples/](samples/), [data/](data/), `config.example.json`, `.gitignore` and the Markdown guides together. Nothing from a parent checkout is required.

Copy **source files**, not a running directory: `config.local.json` names local targets, and `Open IQ Anatomy.html` contains a per-run key. Leave both behind, along with caches, logs and virtual environments. `.gitignore` protects Git operations, not a file-manager copy. Once the source is committed, `git archive -o iq-anatomy.zip HEAD:anatomy` exports only the committed book from the original repository root; use `HEAD` instead if the book is the repository root.

For the next maintainer, start with [AGENTS.md](AGENTS.md). [requirements.md](requirements.md) is the book's design and API contract, including acceptance checks and artwork attribution.
