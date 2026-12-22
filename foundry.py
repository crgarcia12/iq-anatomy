"""Foundry IQ: demonstrate only the configured Search resources."""

import re
import threading

from wire import PROTOCOL, Problem, exchange, stream

VERSION = "2026-11-01-preview"
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,127}\Z")
QUESTION_ACTIONS = {"retrieve", "effort", "stream", "ask", "retriever", "graph-ask"}
SOURCE_KINDS = {"documents": "indexedOneLake", "ontology": "fabricOntology"}
EFFORTS = ("minimal", "low", "medium", "auto")
OUTPUTS = ("extractiveData", "answerSynthesis")


class PluginKnowledge:
    def __init__(self, targets, auth, tenant):
        if not isinstance(targets, list) or any(
                not isinstance(target, dict) or set(target) != {"service", "name"}
                or not all(isinstance(value, str) and NAME.fullmatch(value) for value in target.values())
                for target in targets):
            raise Problem("Set workiq.plugin_knowledge_bases to a list of service and name objects.")
        self.targets = {(target["service"], target["name"]) for target in targets}
        self.auth, self.tenant = auth, tenant

    def allows(self, reference):
        return (isinstance(reference, dict)
                and reference.get("$type") == "FoundryIQKnowledgeBaseReference"
                and all(isinstance(reference.get(key), str) for key in
                        ("foundryIQService", "knowledgeBaseName", "apiVersion"))
                and (reference.get("foundryIQService"), reference.get("knowledgeBaseName")) in self.targets
                and reference.get("apiVersion") in ("2026-04-01", "2026-10-01", VERSION))

    def query(self, trace, reference, question):
        if not self.allows(reference):
            raise Problem("This plugin's Foundry reference is not enabled. Add its service and name "
                          "to workiq.plugin_knowledge_bases and restart.")
        account = self.auth.run("account", "show")
        if account.get("tenantId") != self.tenant or account.get("user", {}).get("type") != "user":
            raise Problem("The direct Foundry query needs an Azure CLI user sign-in in the configured Work IQ demo tenant.")
        host = f"https://{reference['foundryIQService']}.search.windows.net"
        base = "/knowledgebases/" + reference["knowledgeBaseName"]
        version = "?api-version=" + reference["apiVersion"]
        definition, _, _ = exchange(self.auth, trace, host + base + version)
        sources = definition.get("knowledgeSources")
        if not isinstance(sources, list) or not sources:
            raise Problem("The discovered knowledge base has no knowledge sources.")
        params = []
        for source in sources:
            name = source.get("name")
            if not isinstance(name, str) or not NAME.fullmatch(name):
                raise Problem("The knowledge base returned an invalid source name.")
            description, _, _ = exchange(self.auth, trace, host + "/knowledgesources/" + name + version)
            if description.get("kind") != "searchIndex":
                raise Problem("This direct plugin query currently supports searchIndex knowledge sources only.")
            params.append({"knowledgeSourceName": name, "kind": "searchIndex",
                           "includeReferences": True, "includeReferenceSourceData": True})
        payload = {
            "intents": [{"type": "semantic", "search": question}],
            "includeActivity": True, "maxRuntimeInSeconds": 60, "knowledgeSourceParams": params}
        if reference["apiVersion"] != "2026-04-01":
            payload.update(retrievalReasoningEffort={"kind": "minimal"}, outputMode="extractiveData")
            for param in params:
                param.update(alwaysQuerySource=True, failOnError=True)
        body, _, _ = exchange(self.auth, trace, host + base + "/retrieve" + version, payload)
        if not all(isinstance(body.get(key), list) for key in ("response", "activity", "references")):
            raise Problem("Foundry did not return response, activity and references lists.")
        if any(activity.get("error") for activity in body["activity"]):
            raise Problem("A Foundry retrieval activity failed. Inspect its response below.")
        return {"knowledge": body, "reference": reference, "identity": account["user"].get("name", "")}


class Knowledge:
    def __init__(self, config, auth):
        fields = {"endpoint", "kb", "documents", "ontology"}
        graph_fields = {"graph_endpoint", "graph_source", "graph_base"}
        if (not isinstance(config, dict) or set(config) not in (fields, fields | graph_fields)
                or not all(isinstance(v, str) and v for v in config.values())):
            raise Problem("Configure the Foundry base and sources, and either all three graph fields or none.")
        self.host = config["endpoint"].rstrip("/")
        self.graph_host = config.get("graph_endpoint", "").rstrip("/")
        if not all(re.fullmatch(r"https://[a-z0-9][a-z0-9-]*\.search\.windows\.net", h)
                   for h in ([self.host, self.graph_host] if self.graph_host else [self.host])):
            raise Problem("Expected a public Azure Search HTTPS endpoint, with no path or credentials.")
        if any(not NAME.fullmatch(v) for k, v in config.items() if k not in ("endpoint", "graph_endpoint")):
            raise Problem("Invalid knowledge base or source name.")
        self.graph_source, self.graph_base = config.get("graph_source"), config.get("graph_base")
        self.sources = {k: config[k] for k in SOURCE_KINDS}
        self.base = "/knowledgebases/" + config["kb"]
        self.auth = auth
        self.rpc_lock = threading.Lock()
        self.phase, self.session, self.seq = "new", None, 0

    def exchange(self, trace, path, payload=None, *, source_auth=False, rpc=False, graph=False):
        url = (self.graph_host if graph else self.host) + path + "?api-version=" + VERSION
        return exchange(self.auth, trace, url, payload, rpc=rpc, source_auth=source_auth, session=self.session)

    def source(self, trace, which):
        if which not in self.sources:
            raise Problem("Choose one of the two configured sources.")
        body, _, _ = self.exchange(trace, "/knowledgesources/" + self.sources[which])
        if body.get("name") != self.sources[which] or body.get("kind") != SOURCE_KINDS[which]:
            raise Problem("The source no longer matches this explorer's configuration.")
        return body

    def mcp(self, trace, action, question):
        with self.rpc_lock:
            required = {"initialized": "hello", "tools": "ready", "ask": "listed"}
            if action == "initialized" and self.phase != "hello":
                raise Problem("Send initialize first.")
            if action == "tools" and self.phase not in ("ready", "listed"):
                raise Problem("Finish the initialize handshake first.")
            if action == "ask" and self.phase != required["ask"]:
                raise Problem("List tools first so the request uses the advertised schema.")
            if action == "initialize":
                self.phase, self.session = "new", None
            self.seq += 1
            frame = {"jsonrpc": "2.0", "id": self.seq}
            if action == "initialize":
                frame.update(method="initialize", params={"protocolVersion": PROTOCOL, "capabilities": {},
                    "clientInfo": {"name": "foundry-knowledge-explorer", "version": "1"}})
            elif action == "initialized":
                frame = {"jsonrpc": "2.0", "method": "notifications/initialized"}
            elif action == "tools":
                frame.update(method="tools/list")
                self.phase = "ready"
            else:
                frame.update(method="tools/call", params={"name": "knowledge_base_retrieve",
                    "arguments": {"query_variants": [question]}})
            body, status, session = self.exchange(trace, self.base + "/mcp", frame, rpc=True,
                                                 source_auth=action == "ask")
            if action == "initialized":
                if status != 202 or body is not None:
                    raise Problem("Expected HTTP 202 without a JSON-RPC reply for this notification.")
                self.phase = "ready"
                return
            result = body["result"]
            if action == "initialize":
                if result.get("protocolVersion") != PROTOCOL or "tools" not in result.get("capabilities", {}):
                    raise Problem("The server did not agree to this explorer's MCP version and tools capability.")
                self.phase, self.session = "hello", session
            elif action == "tools":
                tool = next((t for t in result.get("tools", []) if t.get("name") == "knowledge_base_retrieve"), {})
                schema = tool.get("inputSchema", {})
                field = schema.get("properties", {}).get("query_variants", {})
                if not (schema.get("required") == ["query_variants"] and field.get("type") == "array"
                        and field.get("minItems") == field.get("maxItems") == 1
                        and field.get("items", {}).get("type") == "string"
                        and field["items"].get("maxLength") == 400):
                    raise Problem("The retrieval tool's input contract differs from the expected schema.")
                self.phase = "listed"
            elif not any(c.get("type") == "text" and c.get("text") for c in result.get("content", [])):
                raise Problem("The retrieval tool did not return text.")

    def entity_graph(self, trace, action, args):
        if not self.graph_host:
            raise Problem("No live entity graph target was supplied to this helper.")
        path = "/knowledgesources/" + self.graph_source
        if action == "graph-status":
            self.exchange(trace, path + "/status", graph=True)
            return
        source, _, _ = self.exchange(trace, path, graph=True)
        p = source.get("azureBlobParameters") or {}
        if source.get("name") != self.graph_source or source.get("kind") != "azureBlob" or not p.get("graphExtraction"):
            raise Problem("The selected source is not a graph-enabled Blob knowledge source.")
        if action == "graph-schema":
            return
        index = (p.get("createdResources") or {}).get("graphIndex")
        if not index or not NAME.fullmatch(index):
            raise Problem("The source has not reported a generated graph index. Check extraction status.")
        fields = "uid,snippet,snippet_parent_id,blob_url"
        if action == "graph-gql":
            gql = args.get("gql")
            if (not isinstance(gql, str) or len(gql) > 1800 or not re.match(r"^\s*MATCH\s", gql, re.I)
                    or not re.search(r"\bLIMIT\s+(?:[1-9]\d?|100)\s*;?\s*$", gql, re.I)):
                raise Problem("Enter a MATCH traversal of up to 1800 characters ending in LIMIT 1 through 100.")
            result, _, _ = self.exchange(trace, f"/indexes('{index}')/docs/search.graph",
                {"gql": gql, "includeStatistics": True, "includeDiagnostics": True, "provenance": {
                    "kind": "hydrate", "maxEvidencePerRow": 10, "hydrateDocuments": {"select": fields}}}, graph=True)
            if not isinstance(result.get("value"), list) or any(
                    d.get("severity") == "error" for d in result.get("@search.graphDiagnostics", [])):
                raise Problem("Search did not return a successful graph row set.")
            return
        body, _, _ = self.exchange(trace, "/knowledgebases/" + self.graph_base + "/retrieve",
            {"messages": [{"role": "user", "content": [{"type": "text", "text": args["question"]}]}],
             "includeActivity": True, "outputMode": "extractiveData", "maxRuntimeInSeconds": 90,
             "knowledgeSourceParams": [{"kind": "azureBlob", "knowledgeSourceName": self.graph_source,
                 "includeReferences": True, "includeReferenceSourceData": True, "failOnError": True,
                 "graphParameters": {"includeQuery": True, "provenance": {"kind": "hydrate",
                     "hydrateDocuments": {"select": fields, "top": 10}}}}]}, graph=True)
        graph_calls = [a for a in body.get("activity", []) if a.get("type") == "graphSearch"
                       and a.get("knowledgeSourceName") == self.graph_source
                       and (a.get("graphSearchArguments") or {}).get("graphIndexName") == index]
        if any(a.get("error") for a in body.get("activity", [])) or not any(
                a["graphSearchArguments"].get("gql") and str(a["graphSearchArguments"].get("outcome")).lower()
                in ("success", "succeeded") for a in graph_calls):
            raise Problem("No successful graph traversal was reported for this source. A text result is not graph evidence.")

    def run(self, trace, action, args):
        q = args.get("question", "")
        if action in QUESTION_ACTIONS and (not isinstance(q, str) or not q.strip() or len(q) > 400):
            raise Problem("Enter one question of 1 to 400 characters.")
        if action in ("graph-schema", "graph-status", "graph-gql", "graph-ask"):
            self.entity_graph(trace, action, args)
        elif action == "base":
            self.exchange(trace, self.base)
        elif action == "source":
            self.source(trace, args.get("source"))
        elif action == "status":
            self.exchange(trace, "/knowledgesources/" + self.sources["documents"] + "/status")
        elif action == "retrieve":
            scope = args.get("source", "all")
            if scope not in ("all", *self.sources):
                raise Problem("Choose documents, ontology or all sources.")
            params = []
            for which, name in self.sources.items():
                source = {"knowledgeSourceName": name, "kind": SOURCE_KINDS[which]}
                if scope != "all" and scope != which:
                    source["neverQuerySource"] = True
                else:
                    source.update(includeReferences=True, includeReferenceSourceData=True, failOnError=True)
                    if scope == which:
                        source["alwaysQuerySource"] = True
                params.append(source)
            payload = {"messages": [{"role": "user", "content": [{"type": "text", "text": q}]}],
                       "includeActivity": True, "maxRuntimeInSeconds": 90,
                       "knowledgeSourceParams": params}
            body, _, _ = self.exchange(trace, self.base + "/retrieve", payload, source_auth=True)
            if any(a.get("error") for a in body.get("activity", [])):
                raise Problem("A retrieval activity reported an error. Inspect its evidence below.")
            if not all(isinstance(body.get(k), list) for k in ("response", "activity", "references")):
                raise Problem("The retrieval response did not contain the expected evidence fields.")
        elif action == "effort":
            effort, output = args.get("effort"), args.get("output")
            if effort not in EFFORTS or output not in OUTPUTS:
                raise Problem("Choose a reasoning effort and an output mode.")
            # One semantic intent is valid at every level; minimal rejects messages and auto starts from one intent.
            payload = {"intents": [{"type": "semantic", "search": q}], "retrievalReasoningEffort": {"kind": effort},
                       "outputMode": output, "includeActivity": True, "maxRuntimeInSeconds": 90,
                       "knowledgeSourceParams": [
                           {"knowledgeSourceName": self.sources["documents"], "kind": SOURCE_KINDS["documents"],
                            "alwaysQuerySource": True, "includeReferences": True, "includeReferenceSourceData": True,
                            "failOnError": True},
                           {"knowledgeSourceName": self.sources["ontology"], "kind": SOURCE_KINDS["ontology"],
                            "neverQuerySource": True}]}
            body, _, _ = self.exchange(trace, self.base + "/retrieve", payload)
            if any(a.get("error") for a in body.get("activity", [])):
                raise Problem("A retrieval activity reported an error. Inspect its evidence below.")
            if not all(isinstance(body.get(k), list) for k in ("response", "activity", "references")):
                raise Problem("The retrieval response did not contain the expected evidence fields.")
        elif action in ("initialize", "initialized", "tools", "ask"):
            self.mcp(trace, action, q)
        elif action == "stream":
            # The body is the ordinary minimal retrieve; only the Accept header opts in to server-sent events.
            payload = {"intents": [{"type": "semantic", "search": q}], "retrievalReasoningEffort": {"kind": "minimal"},
                       "outputMode": "extractiveData", "includeActivity": True, "maxRuntimeInSeconds": 90,
                       "knowledgeSourceParams": [
                           {"knowledgeSourceName": self.sources["documents"], "kind": SOURCE_KINDS["documents"],
                            "alwaysQuerySource": True, "includeReferences": True, "includeReferenceSourceData": True,
                            "failOnError": True},
                           {"knowledgeSourceName": self.sources["ontology"], "kind": SOURCE_KINDS["ontology"],
                            "neverQuerySource": True}]}
            received = stream(self.auth, trace, f"{self.host}{self.base}/retrieve?api-version={VERSION}", payload)
            final = received[-1]["event"] if received else None
            if final == "error":
                raise Problem("The stream ended with a terminal error event; HTTP stays 200 once a stream opens. Inspect it below.")
            if final != "response.completed":
                raise Problem("The stream ended without response.completed, so the result is incomplete.")
        elif action == "retriever":
            source = self.source(trace, "documents")["indexedOneLakeParameters"]
            index = (source.get("createdResources") or {}).get("index", "")
            if not NAME.fullmatch(index) or source.get("ingestionParameters", {}).get("ingestionPermissionOptions") != []:
                raise Problem("Direct query is limited to the starter index with no source permission filters.")
            path = "/indexes/" + index
            index_def, _, _ = self.exchange(trace, path)
            if (index_def.get("name") != index or index_def.get("permissionFilterOption") not in (None, "disabled")
                    or any(f.get("permissionFilter") for f in index_def.get("fields", []))):
                raise Problem("This index requires a different authorization contract; use the KB retrieval step.")
            body, _, _ = self.exchange(trace, path + "/docs/search", {"search": q, "queryType": "agentic",
                "agenticOptions": {"maxRuntimeInSeconds": 60}, "debug": "agentic", "top": 3,
                "select": "uid,doc_url,snippet"})
            if not isinstance(body.get("value"), list):
                raise Problem("Direct search did not return a document list.")
        else:
            raise Problem("Unknown action.")
