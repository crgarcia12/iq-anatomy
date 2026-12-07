# Caldova property underwriting

Eight underwriting policy documents and fifteen evidence checks for a company-specific business plugin. The central case is a coastal warehouse storing new, sealed lithium-ion battery stock: identify appetite, evidence, approvals, binding conditions, and deductible rules without inventing a premium or an approval.

## Import and test

From the application folder, with the Azure CLI user signed in to the tenant and subscription in `target.json`:

```powershell
python .\data\caldova-underwriting\scripts\populate.py --check
python .\data\caldova-underwriting\scripts\populate.py
python .\data\caldova-underwriting\scripts\query.py --verify --wait 60
python .\data\caldova-underwriting\scripts\query.py "Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?"
```

The scripts reuse the existing HR package's transport, validation, ownership, concurrency, upload, and evidence-check helpers. Keep both packages when moving the application. The underwriting package has a separate ownership marker and resources; the HR documents and knowledge base are not overwritten. No new infrastructure, model deployment, API key, or permission assignment is needed.

| Resource | Name |
| --- | --- |
| Connected Search service | `aisearch-knoledge` |
| Index and knowledge source | `caldova-underwriting-policies` |
| Knowledge base | `caldova-underwriting` |
| Foundry project | `caldovadrive08667473-foundry / caldova-insurance` |

The knowledge base returns extractive source evidence. The checks verify policy IDs, source activity, and the required text; they do not prove agent answer quality, business-plugin discovery, or an insurance decision.

## Business plugin

Use **Caldova Property Underwriting** as the plugin name and [plugin-instructions.md](plugin-instructions.md) for its instructions and scope. Reference the new `caldova-underwriting` knowledge base, not `caldova-hr`.

Creating a Search knowledge base does not publish an IQ business plugin. Register the reference in Microsoft IQ and make it available to the intended demo user. The book's **Plugins** page must obtain the real reference through Work IQ `discover`; it never invents a live discovery response. **Plugin query** follows a discovered, locally enabled reference and makes an explicitly labelled direct Foundry request. It does not prove that Work IQ or Cowork executed the plugin.

The new Foundry MCP endpoint is:

```text
https://aisearch-knoledge.search.windows.net/knowledgebases/caldova-underwriting/mcp?api-version=2026-11-01-preview
```

Discover its current tools and schema before connecting an agent. A short search variant is `Caldova coastal lithium warehouse underwriting approvals`.

## Demo sequence

Start with the general coastal-and-battery question. Then use Harbor Quay's EUR 12 million TIV and EUR 4 million PML to show that reinsurance approval depends on either threshold, not both. Ask about a missing flood report, damaged battery returns, and deductible minimums and caps. Finish with a premium-rate or actual-approval question: the policies explicitly prohibit inventing those facts.

Use the book's Real/Mock selector. Mock responses are authored locally; only Real queries validate the published knowledge base and its returned evidence.
