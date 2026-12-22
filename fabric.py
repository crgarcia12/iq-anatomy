"""Fabric IQ: one native ontology MCP endpoint per configured target."""

import base64
import json
import re
import threading
import time
import urllib.parse
from uuid import UUID

from wire import FABRIC, FABRIC_API, PROTOCOL, Problem, exchange

SQL_REQUEST = ("queryLanguage: SQL. Execution target: the SQL analytics endpoint of the lakehouse that backs "
               "this ontology. Return the SQL query that answers this question: ")
TOOLS = {"entities": "list_ontology_entities", "rules": "list_ontology_rules",
         "ask": "ask_ontology", "sql": "ask_ontology"}
GRAPH_QUERIES = ["MATCH (n) RETURN TO_JSON_STRING(n) AS node LIMIT 10", "MATCH (a)-[e]->(b) RETURN a, e, b LIMIT 10"]
WRITES = re.compile(r"\b(INSERT|SET|DELETE|REMOVE|CREATE|DROP|MERGE|DETACH)\b", re.I)
# OneLake endpoint discovery (preview) takes an Azure Storage token, not a Fabric API token.
DISCOVERY = "https://onelake.table.fabric.microsoft.com/api/v2/{workspace}/{item}/endpoints"
STORAGE = "https://storage.azure.com/"


def graph_query(text):
    if (not isinstance(text, str) or len(text) > 1800 or not re.match(r"^\s*MATCH\s", text, re.I)
            or not re.search(r"\bLIMIT\s+(?:[1-9]\d?|100)\s*;?\s*$", text, re.I) or WRITES.search(text)):
        raise Problem("Enter a read-only MATCH query of up to 1800 characters ending in LIMIT 1 through 100.")
    return text.strip()


class Fabric:
    def __init__(self, targets, auth):
        if not isinstance(targets, dict) or not targets:
            raise Problem("Configure at least one Fabric ontology, or omit the fabric section.")
        self.auth, self.targets, self.sessions, self.locks = auth, {}, {}, {}
        for key, item in targets.items():
            if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", key) or not isinstance(item, dict):
                raise Problem("Each Fabric target needs a lowercase key and an ontology configuration.")
            if any(not isinstance(item.get(f), str) or not item[f].strip()
                   for f in ("label", "workspaceName", "ontologyName", "workspace", "ontology")):
                raise Problem(f"Missing workspace or ontology settings for {key}.")
            try:
                workspace, ontology = (UUID(item[f]) for f in ("workspace", "ontology"))
            except ValueError as error:
                raise Problem(f"Use physical workspace and ontology GUIDs for {key}.") from error
            questions = item.get("questions")
            if not isinstance(questions, list) or not questions or not all(
                    isinstance(q, str) and 3 <= len(q.strip()) <= 2000 for q in questions):
                raise Problem(f"Supply at least one example question of 3 to 2000 characters for {key}.")
            self.targets[key] = {f: item[f] for f in ("label", "workspaceName", "ontologyName", "questions")}
            self.targets[key]["endpoint"] = (f"https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/"
                                             f"{workspace}/items/{ontology}/ontologyEndpoint")
            self.targets[key]["discovery"] = DISCOVERY.format(workspace=workspace, item=ontology)
            if item.get("graph") is not None:
                try:
                    graph = UUID(str(item["graph"]))
                except ValueError as error:
                    raise Problem(f"Use the physical GraphModel item GUID for {key}.graph.") from error
                queries = item.get("graphQueries", GRAPH_QUERIES)
                if not isinstance(queries, list) or not queries:
                    raise Problem(f"Supply graphQueries for {key} as a list of read-only MATCH queries.")
                self.targets[key]["graphEndpoint"] = (f"https://api.fabric.microsoft.com/v1/workspaces/{workspace}"
                                                      f"/graphModels/{graph}/executeQuery?beta=true")
                self.targets[key]["graphQueries"] = [graph_query(q) for q in queries]
            self.locks[key] = threading.Lock()

    def run(self, trace, action, args):
        key = args.get("ontology")
        if not isinstance(key, str) or key not in self.targets:
            raise Problem("Choose a configured ontology.")
        if action == "token":
            token = self.auth.get(FABRIC, refresh=True)
            try:
                segment = token.split(".")[1]
                claims = json.loads(base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4)))
            except (IndexError, ValueError) as error:
                raise Problem("Fabric token claims could not be decoded.") from error
            fields = ("name", "upn", "unique_name", "tid", "aud", "appid", "scp", "exp")
            return {"command": f"az account get-access-token --resource {FABRIC}",
                    "claims": {k: claims[k] for k in fields if k in claims}}
        if action == "discover":
            body, _, _ = exchange(self.auth, trace, self.targets[key]["discovery"], audience=STORAGE)
            if not isinstance(body, dict) or not isinstance(body.get("items"), list) or not body["items"]:
                raise Problem("OneLake discovery did not return the addressed item.")
            return
        if action == "graph":
            url = self.targets[key].get("graphEndpoint")
            if not url:
                raise Problem(f"Add the GraphModel item GUID as graph for {key} in config.local.json and restart.")
            payload = {"query": graph_query(args.get("gql"))}
            for _ in range(5):
                body, _, _ = exchange(self.auth, trace, url, payload, audience=FABRIC_API)
                status, result = body.get("status") or {}, body.get("result") or {}
                code = str(status.get("code", ""))
                if code.startswith("02") and result.get("nextPage"):
                    time.sleep(1)
                    url = (self.targets[key]["graphEndpoint"] + "&continuationToken=" +
                           urllib.parse.quote(str(result["nextPage"]), safe=""))
                    continue
                if not code.startswith(("00", "01", "02")):
                    raise Problem(f"GQL status {code or 'missing'}: {status.get('description') or 'the query failed.'}")
                if result.get("kind") != "TABLE" or not isinstance(result.get("data", []), list):
                    raise Problem("Fabric did not return a GQL table.")
                return
            raise Problem("The GQL query was still pending after five polls. Run it again.")
        if action not in ("initialize", "tools", *TOOLS):
            raise Problem("Unknown Fabric action.")
        question = args.get("question", "")
        if action in ("ask", "sql") and (not isinstance(question, str) or not 3 <= len(question.strip()) <= 2000):
            raise Problem("Enter a question of 3 to 2000 characters.")
        url = self.targets[key]["endpoint"]

        def send(frame, session=None):
            return exchange(self.auth, trace, url, {"jsonrpc": "2.0", **frame},
                            audience=FABRIC, rpc=True, session=session)

        with self.locks[key]:
            if action == "initialize" or key not in self.sessions:
                self.sessions.pop(key, None)
                hello, _, issued = send({"id": 1, "method": "initialize", "params": {
                    "protocolVersion": PROTOCOL, "capabilities": {},
                    "clientInfo": {"name": "iq-anatomy", "version": "1"}}})
                if hello["result"].get("protocolVersion") != PROTOCOL or "tools" not in hello["result"].get("capabilities", {}):
                    raise Problem("The ontology did not negotiate the expected protocol and tools capability.")
                send({"method": "notifications/initialized"}, issued)
                self.sessions[key] = issued
            if action == "tools":
                send({"id": 2, "method": "tools/list"}, self.sessions[key])
            elif action in TOOLS:
                arguments = {"request": (SQL_REQUEST if action == "sql" else "") + question} if action in ("ask", "sql") else {}
                send({"id": 3, "method": "tools/call", "params": {"name": TOOLS[action], "arguments": arguments}},
                     self.sessions[key])
