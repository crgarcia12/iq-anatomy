# Caldova HR knowledge

Nine employee-policy documents, repeatable population scripts, and twelve questions for grounded HR demonstrations. The source of truth is `documents`. Policies include eligibility, amounts, approval steps, exceptions, and the owning team.

## Populate and query

Run from the application folder (`iq-anatomy`) using Python 3.10+ and an Azure CLI user sign-in in the tenant and subscription in `target.json`. No Python packages are needed.

```powershell
python .\data\caldova-hr\scripts\populate.py --check
python .\data\caldova-hr\scripts\populate.py
python .\data\caldova-hr\scripts\query.py --verify --wait 60
python .\data\caldova-hr\scripts\query.py "My birthday is on Sunday. Can I take Friday off?"
```

`populate.py` creates a dedicated search index, knowledge source, and knowledge base on the existing Search service. It uploads each short policy as a complete document, preserving the context around exceptions and eligibility. It does not change the existing `policies` index, create paid infrastructure, grant permissions, or use API keys.

Rerunning updates this package's documents and definitions with concurrency checks. The script refuses to overwrite objects without its ownership marker. If a previously uploaded policy is removed or renamed locally, it stops rather than silently retaining obsolete guidance or deleting cloud data. Restore the file or use new resource names in a separate target file. Run the evidence checks after changing policies.

The Azure CLI user needs Search Service Contributor to manage definitions and Search Index Data Contributor to upload documents; querying requires Search Index Data Reader or equivalent data access. The scripts do not assign these roles. Tokens remain in memory. `--check` needs no sign-in or network access.

## Agent connection

The target is the existing Caldova Drive environment:

| Resource | Value |
| --- | --- |
| Foundry project | `caldovadrive08667473-foundry / caldova-insurance` |
| Connected Search service | `aisearch-knoledge` |
| Search index and knowledge source | `caldova-hr-policies` |
| Knowledge base | `caldova-hr` |
| MCP endpoint | `https://aisearch-knoledge.search.windows.net/knowledgebases/caldova-hr/mcp?api-version=2026-11-01-preview` |

This is a Foundry IQ knowledge base backed by the Search service already connected to the Foundry project. It uses minimal-effort extractive retrieval: the knowledge base returns source evidence, and the consuming agent writes the answer. It does not require a separate query-planning model or an additional model deployment.

Connect an MCP-compatible agent to the endpoint above with an authorized Search identity and the `https://search.azure.com` token audience. Discover the advertised tool and schema before calling it. A Foundry project's identity needs its own read permission; the signed-in developer's permissions do not automatically transfer to agents. Creating an agent or granting that identity access is a separate step.

The deployed endpoint advertises `knowledge_base_retrieve` with a required `query_variants` array of one to three search strings, each at most 150 characters and fewer than twelve words. For example:

```json
{"query_variants": ["Caldova birthday leave weekend booking and annual leave"]}
```

These are MCP search strings, not the REST question accepted by `query.py`, which allows up to 400 characters. Rediscover the tool schema when connecting an agent because the hosted contract can change.

Suggested agent instructions:

> Use the Caldova HR knowledge base for company policy questions. Answer only from retrieved evidence. Cite the policy ID, document title, and relevant section. Preserve eligibility rules, deadlines, exceptions, and separate benefit budgets. If the documents do not specify a benefit or the evidence is insufficient, say so and direct the employee to People Operations. Do not invent coverage, imply approval, submit requests, or ask for sensitive personal information.

References include each policy's `policy_id`, `title`, `source_file`, and complete `content`. Filenames identify the local source documents; they are not public web links. The query script prints the service response, source evidence, and retrieval activity rather than generating an answer itself.

`questions.json` includes expected policies and facts for eleven retrieval checks and an unanswered pet-insurance question for checking an agent's refusal to invent benefits. Automated checks validate retrieval evidence, not the quality of an agent's prose or its behavior on the unanswered question.

See [Foundry agent connections](https://learn.microsoft.com/azure/foundry/agents/how-to/foundry-iq-connect) and [knowledge base retrieval](https://learn.microsoft.com/azure/search/agentic-retrieval-how-to-retrieve) for the service contracts.
