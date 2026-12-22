"""Microsoft IQ: business plugin structure and retrieval through the Fabric REST API, as the Azure CLI user."""

import urllib.parse
from uuid import UUID

from wire import FABRIC_API, Problem, exchange

API = "https://api.fabric.microsoft.com/v1"
BUDGETS = (256, 512, 1024, 2048, 4096, 8192)
MAX_SECTIONS, MAX_GROUPS, MAX_CONTEXTS = 3, 6, 10
DEFAULT_QUERIES = ["Can Caldova insure a coastal warehouse storing lithium batteries, and who must approve it?",
                   "Which skills help an underwriter review a small-boat claim?"]


def quoted(path):
    """Encode a playbook logical path segment by segment; reject traversal."""
    parts = path.split("/") if isinstance(path, str) else []
    if not parts or any(p in ("", ".", "..") or len(p) > 256 for p in parts):
        raise Problem("The service returned an invalid playbook path.")
    return "/".join(urllib.parse.quote(p, safe="") for p in parts)


class MicrosoftIQ:
    def __init__(self, config, auth):
        if not isinstance(config, dict) or "tenant" not in config or set(config) - {"tenant", "playbooks", "queries"}:
            raise Problem("Configure microsoftiq with the demo tenant and optional playbooks and queries.")
        try:
            self.tenant = str(UUID(str(config["tenant"])))
        except ValueError as error:
            raise Problem("Use the demo tenant's GUID for microsoftiq.tenant.") from error
        playbooks, queries = config.get("playbooks", []), config.get("queries", DEFAULT_QUERIES)
        if not isinstance(playbooks, list) or not all(isinstance(p, dict) and set(p) == {"label", "workspace", "playbook"}
                                                      and isinstance(p["label"], str) and p["label"].strip()
                                                      for p in playbooks):
            raise Problem("List microsoftiq.playbooks as objects with label, workspace and playbook.")
        try:
            self.playbooks = {str(i): {"label": p["label"], "workspace": str(UUID(p["workspace"])),
                                       "playbook": str(UUID(p["playbook"]))} for i, p in enumerate(playbooks)}
        except (TypeError, ValueError) as error:
            raise Problem("Use workspace and playbook item GUIDs for microsoftiq.playbooks.") from error
        if not isinstance(queries, list) or not queries or not all(
                isinstance(q, str) and 1 <= len(q.strip()) <= 2000 for q in queries):
            raise Problem("Supply microsoftiq example queries of 1 to 2000 characters.")
        self.auth = auth
        self.public = {"playbooks": [{"id": k, "label": v["label"]} for k, v in self.playbooks.items()], "queries": queries}

    def identity(self):
        account = self.auth.run("account", "show")
        if account.get("tenantId") != self.tenant or account.get("user", {}).get("type") != "user":
            raise Problem("Microsoft IQ reads need an Azure CLI user sign-in in the configured demo tenant.")
        return account["user"].get("name", "")

    def get(self, trace, path):
        body, _, _ = exchange(self.auth, trace, API + path, audience=FABRIC_API)
        return body

    def children(self, node, kind):
        values = ((node.get("children") or {}).get("value")) or []
        return [c for c in values if isinstance(c, dict) and c.get("type") == kind and isinstance(c.get("path"), str)]

    def structure(self, trace, target):
        base = f"/workspaces/{target['workspace']}/playbooks/{target['playbook']}"
        item = self.get(trace, base)
        name = item.get("displayName")
        if not isinstance(name, str) or not name:
            raise Problem("The playbook did not report a display name; its section paths start from that name.")
        preference = self.get(trace, base + "/userPreference")
        sections, queue, budget = [], [name], MAX_CONTEXTS
        while queue and len(sections) < MAX_SECTIONS:
            path = queue.pop(0)
            section = self.get(trace, f"{base}/sections/{quoted(path)}?resource=section")
            entry = {"path": path, "description": section.get("description"), "groups": [],
                     "subsections": [c["path"] for c in self.children(section, "section")]}
            queue += entry["subsections"]
            for root in self.children(section, "contextRoot")[:1]:
                listed = self.get(trace, f"{base}/sections/{quoted(root['path'])}?resource=contextRoot")
                for ref in self.children(listed, "group")[:MAX_GROUPS]:
                    group = self.get(trace, f"{base}/sections/{quoted(ref['path'])}?resource=group")
                    contexts = []
                    for ctx in self.children(group, "context")[:budget]:
                        body = self.get(trace, f"{base}/sections/{quoted(ctx['path'])}?resource=context")
                        contexts.append({"path": ctx["path"], "summary": body.get("summary"), "reference": body.get("reference"),
                                         "content": {"type": body["content"].get("type")} if body.get("content") else None})
                    budget -= len(contexts)
                    entry["groups"].append({"path": ref["path"], "description": group.get("description"),
                                            "contexts": contexts, "total": len(self.children(group, "context"))})
            sections.append(entry)
        return {"name": name, "description": item.get("description"), "preference": preference,
                "sections": sections, "unread": queue}

    def run(self, trace, action, args):
        if action == "retrieve":
            text, budget = args.get("text"), args.get("budget", 2048)
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 2000:
                raise Problem("Enter a query of 1 to 2000 characters.")
            if budget not in BUDGETS:
                raise Problem("Choose a token budget from the list.")
            who = self.identity()
            body, _, _ = exchange(self.auth, trace, API + "/microsoftIQ/retrieve",
                                  {"query": {"text": text.strip()}, "tokenBudget": budget}, audience=FABRIC_API)
            if not isinstance(body.get("results"), list):
                raise Problem("Microsoft IQ did not return a results list.")
            return {"identity": who}
        if action == "structure":
            target = self.playbooks.get(str(args.get("playbook", "")))
            if target is None:
                raise Problem("Choose a playbook listed in microsoftiq.playbooks." if self.playbooks else
                              "Add the plugin's workspace and playbook item IDs to microsoftiq.playbooks and restart.")
            who = self.identity()
            return {"identity": who, "playbook": self.structure(trace, target)}
        raise Problem("Unknown Microsoft IQ action.")
