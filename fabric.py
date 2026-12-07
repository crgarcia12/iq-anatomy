"""Fabric IQ: one native ontology MCP endpoint per configured target."""

import base64
import json
import re
import threading
from uuid import UUID

from wire import FABRIC, PROTOCOL, Problem, exchange

SQL_REQUEST = ("queryLanguage: SQL. Execution target: the SQL analytics endpoint of the lakehouse that backs "
               "this ontology. Return the SQL query that answers this question: ")
TOOLS = {"entities": "list_ontology_entities", "rules": "list_ontology_rules",
         "ask": "ask_ontology", "sql": "ask_ontology"}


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
