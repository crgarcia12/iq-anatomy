"""Publish Caldova HR policies to a dedicated Foundry IQ knowledge base."""

import argparse
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parents[1]))
from wire import NoRedirect, Problem, SEARCH, SignIn

VERSION = "2026-11-01-preview"
OWNER = "Managed by IQ Anatomy Caldova HR data package."
SEMANTIC = "hr-semantic"
NAME = re.compile(r"[a-z0-9][a-z0-9-]{1,126}[a-z0-9]\Z")


def load_target(path):
    target = json.loads(path.read_text(encoding="utf-8-sig"))
    fields = {"tenant", "subscription", "search_endpoint", "index", "knowledge_source",
              "knowledge_base", "project_endpoint"}
    if not isinstance(target, dict) or set(target) != fields or not all(
            isinstance(value, str) and value for value in target.values()):
        raise Problem("Use the fields in target.json, with nonempty string values.")
    if not re.fullmatch(r"https://[a-z0-9-]+\.search\.windows\.net", target["search_endpoint"]):
        raise Problem("Use a public Azure AI Search HTTPS endpoint without a path or credentials.")
    if any(not NAME.fullmatch(target[field]) for field in ("index", "knowledge_source", "knowledge_base")):
        raise Problem("Index, source, and knowledge base names must be lowercase names of 3 to 128 characters.")
    return target


class SearchClient:
    def __init__(self, target):
        self.target, self.auth = target, SignIn()
        account = self.auth.run("account", "show")
        if (account.get("tenantId") != target["tenant"] or account.get("id") != target["subscription"]
                or account.get("user", {}).get("type") != "user"):
            raise Problem("Sign in as a user in the tenant and subscription specified by target.json, "
                          "then select that subscription with az account set. No changes were made.")

    def request(self, method, path, body=None, *, missing_ok=False, headers=None):
        token = self.auth.get(SEARCH)
        request = urllib.request.Request(
            self.target["search_endpoint"] + path + "?api-version=" + VERSION,
            method=method, data=json.dumps(body).encode() if body is not None else None,
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json",
                     "Accept": "application/json", **(headers or {})})
        try:
            try:
                response = urllib.request.build_opener(NoRedirect()).open(request, timeout=180)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status, raw = response.status, response.read(4_000_001)
        except OSError as error:
            raise Problem(f"Search connection failed: {error}") from error
        if status == 404 and missing_ok:
            return None
        if len(raw) > 4_000_000:
            raise Problem("Search response exceeded the 4 MB limit.")
        text = raw.decode("utf-8", errors="replace").replace(token, "[redacted]")
        if not 200 <= status < 300:
            if status == 403:
                raise Problem(f"{method} {path}: HTTP 403. Check Search Service Contributor for definitions "
                              "and Search Index Data Contributor for uploads (Reader for queries). "
                              "New role assignments may take several minutes to propagate. " + text[:2000])
            raise Problem(f"{method} {path}: HTTP {status}: {text[:2000]}")
        if status == 204 and method == "PUT" and not raw:
            return {}
        try:
            result = json.loads(text)
        except ValueError as error:
            raise Problem(f"{method} {path}: expected a JSON response.") from error
        if status == 206:
            raise Problem(f"{method} {path}: Search returned partial results.")
        if not isinstance(result, dict):
            raise Problem(f"{method} {path}: expected a JSON object.")
        return result


def documents(folder, *, prefix="HR"):
    files = sorted(folder.glob("*.md"))
    if not files:
        raise Problem(f"No policy Markdown files found in {folder}.")
    docs, policy_ids = [], set()
    for path in files:
        content = path.read_text(encoding="utf-8-sig").strip()
        policy = re.search(r"^Policy ID: (" + re.escape(prefix) + r"-\d{3})$", content, re.M)
        if (not content.startswith("# ") or not policy or not NAME.fullmatch(path.stem)
                or len(content) > 32000):
            raise Problem(f"{path.name}: expected a title, Policy ID, a lowercase filename, and at most 32000 characters.")
        if policy[1] in policy_ids:
            raise Problem(f"Duplicate policy ID: {policy[1]}.")
        policy_ids.add(policy[1])
        docs.append({"id": path.stem, "policy_id": policy[1], "title": content.splitlines()[0][2:],
                     "content": content, "source_file": path.name})
    if len(docs) > 100:
        raise Problem("This package supports at most 100 policy documents.")
    return docs


def definitions(target, *, owner=OWNER, semantic=SEMANTIC, topic=None):
    fields = [
        {"name": "id", "type": "Edm.String", "key": True, "filterable": True},
        {"name": "policy_id", "type": "Edm.String", "filterable": True},
        {"name": "title", "type": "Edm.String", "searchable": True, "analyzer": "en.microsoft"},
        {"name": "content", "type": "Edm.String", "searchable": True, "analyzer": "en.microsoft"},
        {"name": "source_file", "type": "Edm.String"},
    ]
    index = {
        "name": target["index"], "description": owner + " " + (topic or "Employee policies and benefits."),
        "fields": fields,
        "semantic": {"defaultConfiguration": semantic, "configurations": [{
            "name": semantic, "prioritizedFields": {
                "titleField": {"fieldName": "title"},
                "prioritizedContentFields": [{"fieldName": "content"}]}}]},
    }
    source = {
        "name": target["knowledge_source"], "kind": "searchIndex",
        "description": owner + " " + (topic or "Birthday leave, holidays, flexibility, wellbeing, learning, family care, "
                       "volunteering, expenses, and onboarding at Caldova."),
        "searchIndexParameters": {
            "searchIndexName": target["index"], "semanticConfigurationName": semantic,
            "searchFields": [{"name": "title"}, {"name": "content"}],
            "sourceDataFields": [{"name": field["name"]} for field in fields]},
    }
    base = {
        "name": target["knowledge_base"], "description": owner + " " + (topic or "Caldova employee HR policies with source evidence."),
        "knowledgeSources": [{"name": target["knowledge_source"]}],
        "retrievalReasoningEffort": {"kind": "minimal"}, "outputMode": "extractiveData",
    }
    return [(f"/indexes/{target['index']}", index),
            (f"/knowledgesources/{target['knowledge_source']}", source),
            (f"/knowledgebases/{target['knowledge_base']}", base)]


def populate(client, docs, *, owner=OWNER, semantic=SEMANTIC, topic=None):
    resources = definitions(client.target, owner=owner, semantic=semantic, topic=topic)
    existing = {}
    for path, _ in resources:
        resource = client.request("GET", path, missing_ok=True)
        if resource is not None and not str(resource.get("description", "")).startswith(owner):
            raise Problem(f"Refusing to overwrite {path}: it is not owned by this data package.")
        existing[path] = resource
    index_path = resources[0][0]
    if existing[index_path] is not None:
        current = client.request("POST", index_path + "/docs/search",
                                 {"search": "*", "select": "id", "top": 1000, "count": True})
        keys = {item["id"] for item in current["value"]}
        if current.get("@odata.nextLink") or current.get("@odata.count", len(keys)) != len(keys):
            raise Problem("Cannot inspect the complete existing index. No writes were made.")
        stale = keys - {doc["id"] for doc in docs}
        if stale:
            raise Problem("Remote policies are missing locally: " + ", ".join(sorted(stale)) +
                          ". Restore the files or choose new resource names; this script never deletes policies.")
    for path, definition in resources:
        previous = existing[path]
        if previous is not None and not previous.get("@odata.etag"):
            raise Problem(f"{path}: missing concurrency token. No writes were made.")
    for path, definition in resources:
        previous = existing[path]
        conditions = {"If-Match": previous["@odata.etag"]} if previous is not None else {"If-None-Match": "*"}
        client.request("PUT", path, definition, headers=conditions)
        print(f"Configured {path}", flush=True)
        if path == index_path:
            result = client.request("POST", index_path + "/docs/index",
                                    {"value": [{"@search.action": "upload", **doc} for doc in docs]})
            outcomes = result.get("value", [])
            if (len(outcomes) != len(docs) or {item.get("key") for item in outcomes} != {doc["id"] for doc in docs}
                    or any(item.get("status") is not True for item in outcomes)):
                raise Problem("Policy upload did not fully succeed: " + json.dumps(outcomes))
            print(f"Uploaded {len(docs)} policy documents.", flush=True)
    endpoint = client.target["search_endpoint"]
    base = client.target["knowledge_base"]
    print(f"Knowledge base: {endpoint}/knowledgebases/{base}?api-version={VERSION}")
    print(f"MCP endpoint: {endpoint}/knowledgebases/{base}/mcp?api-version={VERSION}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", type=Path, default=ROOT / "target.json")
    parser.add_argument("--check", action="store_true", help="Validate local documents and definitions without Azure access.")
    args = parser.parse_args()
    target, docs = load_target(args.target), documents(ROOT / "documents")
    if args.check:
        definitions(target)
        print(f"Validated {len(docs)} policies. Target: {target['search_endpoint']} / {target['knowledge_base']}")
        return
    populate(SearchClient(target), docs)


if __name__ == "__main__":
    try:
        main()
    except (Problem, OSError, ValueError) as error:
        sys.exit(f"Caldova HR: {error}")
