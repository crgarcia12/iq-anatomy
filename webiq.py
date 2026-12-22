"""Web IQ: grounded public-web evidence, read with the developer's own Web IQ credentials."""

import os
import re
import threading

from wire import Problem, anonymous, exchange

BASE = "https://api.microsoft.ai"
REST = BASE + "/v3"
MCP = REST + "/mcp"
MANAGEMENT = BASE + "/v1/customer"
PROTOCOLS = {"2025-11-25", "2025-06-18", "2025-03-26"}
ENV = re.compile(r"[A-Z][A-Z0-9_]{0,63}\Z")
SCOPE = re.compile(r"[A-Za-z0-9._-]{1,128}\Z")
BILLING = re.compile(r"[A-Za-z0-9-]{1,64}\Z")
FRESHNESS = {"", "day", "week", "month", "year"}
MCP_TOOLS = {"web", "news", "auto"}
FILTERS = {"": None, "web-news": ["web", "news"], "weather": ["weather"], "calendar": ["calendar"]}
DEFAULT_QUESTIONS = ["How should a warehouse store new, sealed lithium-ion batteries?",
                     "storm surge warning coastal ports",
                     "What is the weather at the coast in Rotterdam, and what storm news is there?",
                     "Is 25 December 2026 a public holiday in the Netherlands?"]


class Secret:
    """Reads one credential from the helper's environment at call time; it never reaches the browser or a file."""

    def __init__(self, variable):
        self.variable = variable

    def get(self, audience=None):
        value = os.environ.get(self.variable, "").strip() if self.variable else ""
        if not value:
            raise Problem(f"Set the {self.variable} environment variable before starting the helper." if self.variable else
                          "Name an environment variable for this credential in config.local.json.")
        return value


class WebIQ:
    def __init__(self, config, _auth):
        fields = {"key_env", "management_token_env", "scopes", "questions"}
        if not isinstance(config, dict) or not set(config) <= fields:
            raise Problem("Configure Web IQ with key_env and optional management_token_env, scopes and questions.")
        key_env, token_env = config.get("key_env", "WEBIQ_API_KEY"), config.get("management_token_env", "")
        if not isinstance(key_env, str) or not ENV.fullmatch(key_env) or (token_env and (
                not isinstance(token_env, str) or not ENV.fullmatch(token_env))):
            raise Problem("Name Web IQ credentials by environment variable, for example WEBIQ_API_KEY; never paste the value.")
        scopes, questions = config.get("scopes", []), config.get("questions", DEFAULT_QUESTIONS)
        if not isinstance(scopes, list) or not all(isinstance(s, str) and SCOPE.fullmatch(s) for s in scopes):
            raise Problem("Set webiq.scopes to Web IQ scope names (letters, digits, '.', '_' or '-').")
        if not isinstance(questions, list) or not questions or not all(
                isinstance(q, str) and 1 <= len(q.strip()) <= 1000 for q in questions):
            raise Problem("Supply Web IQ example questions of 1 to 1000 characters.")
        self.key, self.management = Secret(key_env), Secret(token_env)
        self.scopes = scopes
        self.public = {"keyEnv": key_env, "managementTokenEnv": token_env, "scopes": scopes, "questions": questions}
        self.lock = threading.Lock()
        self.session = self.tools = None

    def search(self, trace, path, payload):
        body, _, _ = exchange(self.key, trace, REST + path, payload, key_header="x-apikey")
        return body

    def rpc(self, trace, frame, session=None, protocol=None):
        return exchange(self.key, trace, MCP, {"jsonrpc": "2.0", **frame}, rpc=True, key_header="x-apikey",
                        session=session, **({"protocol": protocol} if protocol else {}))

    def connect(self, trace):
        self.session = self.tools = None
        hello, _, issued = self.rpc(trace, {"id": 1, "method": "initialize", "params": {
            "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "iq-anatomy", "version": "1"}}})
        result = hello["result"]
        if result.get("protocolVersion") not in PROTOCOLS or "tools" not in result.get("capabilities", {}):
            raise Problem("Web IQ did not negotiate a supported MCP version with the tools capability.")
        self.rpc(trace, {"method": "notifications/initialized"}, issued, result["protocolVersion"])
        self.session = {"id": issued, "protocol": result["protocolVersion"], "seq": 1}

    def send(self, trace, method, params=None):
        self.session["seq"] += 1
        frame = {"id": self.session["seq"], "method": method, **({"params": params} if params is not None else {})}
        body, _, _ = self.rpc(trace, frame, self.session["id"], self.session["protocol"])
        return body["result"]

    def catalog(self, trace):
        tools = self.send(trace, "tools/list").get("tools")
        if not isinstance(tools, list):
            raise Problem("Web IQ did not return a tool list.")
        self.tools = {t["name"]: t for t in tools if isinstance(t, dict) and isinstance(t.get("name"), str)}
        return tools

    def scope(self, args, required=False):
        name = args.get("scope") or ""
        if not name and not required:
            return None
        if name not in self.scopes:
            raise Problem("Choose a scope listed in webiq.scopes." if self.scopes else
                          "Add your Web IQ scope names to webiq.scopes in config.local.json and restart.")
        return name

    def definitions(self, trace, args):
        token = self.management
        resources, _, _ = exchange(token, trace, MANAGEMENT + "/authorized-resources")
        accounts = [a for a in resources.get("billingAccounts") or [] if isinstance(a, dict)]
        if len(accounts) != 1 or not BILLING.fullmatch(str(accounts[0].get("billingAccountId", ""))):
            raise Problem("Expected exactly one authorized Web IQ billing account; this helper does not choose between several.")
        base = f"{MANAGEMENT}/billing-accounts/{accounts[0]['billingAccountId']}/scopes"
        listed, _, _ = exchange(token, trace, base + "?pageSize=50")
        name = self.scope(args)
        if name:
            exchange(token, trace, f"{base}/{name}")
        return {"listed": listed, "account": accounts[0]}

    def run(self, trace, action, args):
        if action == "challenge":
            status, body = anonymous(trace, REST + "/search/web", {"query": "lithium-ion battery storage"})
            if status not in (401, 403):
                raise Problem(f"Expected Web IQ to refuse a request without credentials; received HTTP {status}.")
            return {"status": status, "refusal": body}
        if action == "definitions":
            return self.definitions(trace, args)
        if action == "mcp":
            with self.lock:
                self.connect(trace)
                return {"tools": self.catalog(trace)}
        query = args.get("text", "")
        if not isinstance(query, str) or not 1 <= len(query.strip()) <= 1000:
            raise Problem("Enter a query of 1 to 1000 characters.")
        query, freshness = query.strip(), args.get("freshness") or ""
        if freshness not in FRESHNESS:
            raise Problem("Choose day, week, month or year freshness, or none.")
        fresh = {"freshness": freshness} if freshness else {}
        if action == "web":
            self.search(trace, "/search/web", {"query": query, "maxResults": 5, "contentFormat": "passage",
                                                "maxLength": 1200, **fresh})
        elif action == "news":
            self.search(trace, "/search/news", {"query": query, "maxResults": 5, **fresh})
        elif action == "auto":
            mode, only = args.get("mode", "lite"), args.get("filter", "")
            if mode not in ("lite", "advanced") or only not in FILTERS:
                raise Problem("Choose lite or advanced mode, and an answer type from the list.")
            self.search(trace, "/auto", {"query": query, "mode": mode, "maxCitations": 5,
                                         **({"responseFilter": FILTERS[only]} if FILTERS[only] else {})})
        elif action == "scope":
            name = self.scope(args, required=True)
            request = {"query": query, "maxResults": 5, "contentFormat": "passage", "maxLength": 600}
            self.search(trace, "/search/web", request)
            self.search(trace, "/search/web", {**request, "scopeName": name, "failOnMissingScope": True})
        elif action == "mcp-call":
            tool, name = args.get("tool"), self.scope(args)
            if tool not in MCP_TOOLS:
                raise Problem("Choose the web, news or auto tool.")
            with self.lock:
                if self.session is None:
                    self.connect(trace)
                if self.tools is None:
                    self.catalog(trace)
                if tool not in self.tools:
                    raise Problem(f"Web IQ does not advertise the {tool} tool for this AppID.")
                arguments = {"query": query, **({"scopeName": name, "failOnMissingScope": True} if name else {})}
                advertised = (self.tools[tool].get("inputSchema") or {}).get("properties") or {}
                unknown = [key for key in arguments if key not in advertised]
                if unknown:
                    raise Problem(f"The {tool} tool does not advertise {', '.join(unknown)}; nothing was sent.")
                self.send(trace, "tools/call", {"name": tool, "arguments": arguments})
        else:
            raise Problem("Unknown Web IQ action.")
