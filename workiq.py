"""Work IQ: the hosted Work IQ MCP endpoint, analysed with the user's own delegated sign-in."""

import base64
import hashlib
import hmac
import http.server
import io
import json
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from uuid import UUID
import zipfile

from foundry import PluginKnowledge
from wire import PROTOCOL, NoRedirect, Problem, exchange, safe

ENDPOINT = "https://workiq.svc.cloud.microsoft/mcp"
METADATA = "https://workiq.svc.cloud.microsoft/.well-known/oauth-protected-resource/mcp"
A2A = "https://workiq.svc.cloud.microsoft/a2a"
A2A_METADATA = "https://workiq.svc.cloud.microsoft/.well-known/oauth-protected-resource/a2a"
A2A_CARD = A2A + "/.well-known/agent-card.json"
# Discovery returns skill packages as opaque Work IQ catalog links; only these links receive the Work IQ token.
ARTIFACT = re.compile(re.escape("https://workiq.svc.cloud.microsoft/api/catalogs/artifact-references/") +
                      r"[A-Za-z0-9_-]{1,4000}")
ARTIFACT_LIMIT = 4_000_000
TEXT_FILES = (".md", ".markdown", ".txt", ".json", ".yaml", ".yml", ".csv", ".xml", ".html")
# The public client and loopback port declared by the official `workiq` plugin's hosted MCP configuration.
CLIENT = "ba081686-5d24-4bc6-a0d6-d034ecffed87"
SCOPE = "fdcc1f02-fc51-4226-8753-f668596af7f7/WorkIQAgent.Ask"
REDIRECT_PORT = 12798
PROTOCOLS = {"2025-11-25", "2025-06-18", "2025-03-26"}
WRITES = {"do_action", "create_entity", "update_entity", "delete_entity", "upload_blob"}
READS = {"retrieve", "ask", "list_agents", "fetch", "search_paths", "get_schema", "call_function", "fetch_blob"}
# Work IQ annotates ask as destructive while documenting that it cannot make changes; only the Ask plate may call it.
DELEGATION = "ask"
STRATEGIES = ("grounding", "copilot")


def claims_of(token):
    try:
        segment = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4)))
    except (IndexError, ValueError) as error:
        raise Problem("The Work IQ token claims could not be decoded.") from error


def first_line(text):
    return str(text or "").strip().splitlines()[0][:300] if str(text or "").strip() else ""


def unpack(raw):
    try:
        archive = zipfile.ZipFile(io.BytesIO(raw))
    except zipfile.BadZipFile as error:
        raise Problem("The skill package is not a readable ZIP file.") from error
    with archive:
        entries = [info for info in archive.infolist() if not info.is_dir()]
        if len(entries) > 200 or sum(info.file_size for info in entries) > 20_000_000:
            raise Problem("The skill package is too large to display.")
        files, budget = [], 2_000_000
        for info in entries:
            item = {"name": info.filename, "size": info.file_size}
            if info.filename.lower().endswith(TEXT_FILES) and info.file_size <= min(budget, 500_000):
                item["text"] = archive.read(info).decode("utf-8", errors="replace")
                budget -= info.file_size
            files.append(item)
        return files


class Callback(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        query = {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
        if url.path not in ("", "/") or "state" not in query or self.server.result:
            self.send_response(404)
            self.end_headers()
            return
        self.server.result = query
        body = ("<!doctype html><meta charset=utf-8><title>IQ Anatomy</title>"
                "<p>Sign-in received. Close this tab and return to IQ Anatomy.</p>").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'")
        self.end_headers()
        self.wfile.write(body)


class WorkSignIn:
    """Interactive PKCE sign-in in an explicitly chosen browser profile. Tokens stay in process memory."""

    def __init__(self, tenant, account, browser, profile, client):
        self.tenant, self.account, self.browser, self.profile, self.client = tenant, account, browser, profile, client
        self.authority = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0"
        self.lock = threading.Lock()
        self.token, self.expires, self.refresh = "", 0, None

    def accept(self, reply):
        token = reply.get("access_token")
        if not token or not reply.get("expires_in"):
            raise Problem("Entra did not return a usable, expiring Work IQ token.")
        claims = claims_of(token)
        if claims.get("tid") != self.tenant:
            raise Problem("The token was issued by a different tenant than the configured Work IQ tenant; it was discarded.")
        if "WorkIQAgent.Ask" not in str(claims.get("scp", "")).split():
            raise Problem("The token does not carry the delegated WorkIQAgent.Ask scope.")
        self.token, self.expires = token, time.time() + int(reply["expires_in"])
        self.refresh = reply.get("refresh_token") or self.refresh

    def redeem(self, fields):
        data = urllib.parse.urlencode({"client_id": self.client, "scope": SCOPE + " offline_access openid profile",
                                       **fields}).encode()
        request = urllib.request.Request(self.authority + "/token", data=data, method="POST",
                                         headers={"Content-Type": "application/x-www-form-urlencoded"})
        try:
            try:
                res = urllib.request.build_opener(NoRedirect()).open(request, timeout=60)
            except urllib.error.HTTPError as error:
                res = error
            with res:
                status, raw = res.status, res.read(1_000_001)
        except OSError as error:
            raise Problem(f"Entra connection failed: {error}") from error
        try:
            reply = json.loads(raw)
        except ValueError as error:
            raise Problem(f"Entra returned HTTP {status} without JSON.") from error
        if status != 200:
            raise Problem(f"Sign-in failed: {reply.get('error', status)}: {first_line(reply.get('error_description'))}")
        return reply

    def open(self, url):
        subprocess.Popen([self.browser, f"--profile-directory={self.profile}", url],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def interactive(self, switch=False):
        verifier = secrets.token_urlsafe(64)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        state, redirect = secrets.token_urlsafe(24), f"http://localhost:{REDIRECT_PORT}"
        params = {"client_id": self.client, "response_type": "code", "redirect_uri": redirect, "response_mode": "query",
                  "scope": SCOPE + " offline_access openid profile", "state": state,
                  "code_challenge": challenge, "code_challenge_method": "S256"}
        if switch:
            params["prompt"] = "select_account"
        elif self.account:
            params["login_hint"] = self.account
        try:
            listener = http.server.HTTPServer(("127.0.0.1", REDIRECT_PORT), Callback)
        except OSError as error:
            raise Problem(f"Port {REDIRECT_PORT} is busy; close the other Work IQ sign-in and retry.") from error
        listener.result, listener.timeout = None, 1
        try:
            self.open(self.authority + "/authorize?" + urllib.parse.urlencode(params))
            deadline = time.monotonic() + 180
            while listener.result is None and time.monotonic() < deadline:
                listener.handle_request()
        except OSError as error:
            raise Problem("The configured browser could not be started.") from error
        finally:
            listener.server_close()
        result = listener.result
        if result is None:
            raise Problem("No sign-in completed within three minutes.")
        if not hmac.compare_digest(result.get("state", ""), state):
            raise Problem("The sign-in response did not match this request.")
        if "error" in result:
            detail = first_line(result.get("error_description"))
            if re.search(r"AADSTS(65001|90094|90095|65004)|consent", detail, re.I):
                raise Problem("Work IQ needs administrator consent for this client in the tenant before this user can sign in. "
                              f"See the Developer guide, Who may call it. ({detail})")
            raise Problem(f"Sign-in failed: {result['error']}: {detail}")
        self.accept(self.redeem({"grant_type": "authorization_code", "code": result.get("code", ""),
                                 "redirect_uri": redirect, "code_verifier": verifier}))

    def sign_in(self, switch=False):
        with self.lock:
            if switch or not self.token:
                self.token, self.expires, self.refresh = "", 0, None if switch else self.refresh
                self.interactive(switch)
            elif time.time() + 180 >= self.expires:
                self.renew()
            return claims_of(self.token)

    def renew(self):
        if not self.refresh:
            raise Problem("The Work IQ sign-in expired. Sign in again on the Delegated token plate.")
        try:
            self.accept(self.redeem({"grant_type": "refresh_token", "refresh_token": self.refresh}))
        except Problem:
            self.token, self.expires, self.refresh = "", 0, None
            raise Problem("The Work IQ sign-in could not be renewed. Sign in again on the Delegated token plate.")

    def get(self, audience=None, refresh=False):
        with self.lock:
            if not self.token:
                raise Problem("Sign in first on the Delegated token plate.")
            if time.time() + 180 >= self.expires:
                self.renew()
            return self.token


class WorkIQ:
    def __init__(self, config, _auth):
        fields = {"tenant", "account", "browser", "browser_profile", "client_id", "questions", "plugin_knowledge_bases"}
        if not isinstance(config, dict) or not {"tenant", "browser", "browser_profile"} <= set(config) <= fields:
            raise Problem("Configure Work IQ with tenant, browser and browser_profile "
                          "(account, client_id and questions are optional).")
        try:
            tenant = str(UUID(str(config["tenant"])))
            client = str(UUID(str(config.get("client_id", CLIENT))))
        except ValueError as error:
            raise Problem("Use GUIDs for the Work IQ tenant and client_id, not domain or display names.") from error
        browser, profile, account = config["browser"], config["browser_profile"], config.get("account", "")
        if not isinstance(browser, str) or not Path(browser).is_absolute() or not Path(browser).is_file():
            raise Problem("Set workiq.browser to the absolute path of the browser executable.")
        if not isinstance(profile, str) or not re.fullmatch(r"[A-Za-z0-9 _.-]{1,64}", profile):
            raise Problem("Set workiq.browser_profile to the profile directory name, for example Profile 7.")
        if not isinstance(account, str) or (account and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", account)):
            raise Problem("Set workiq.account to the demo account's sign-in name, or omit it.")
        questions = config.get("questions", ["What are the main topics in my recent meetings and emails?"])
        if not isinstance(questions, list) or not questions or not all(
                isinstance(q, str) and 1 <= len(q.strip()) <= 2000 for q in questions):
            raise Problem("Supply Work IQ example questions of 1 to 2000 characters.")
        self.auth = WorkSignIn(tenant, account, browser, profile, client)
        self.knowledge = PluginKnowledge(config.get("plugin_knowledge_bases", []), _auth, tenant)
        self.plugins = []
        self.skills = []
        self.public = {"account": account, "questions": questions, "endpoint": ENDPOINT, "strategies": list(STRATEGIES),
                       "client": client, "official": client == CLIENT,
                       "pluginKnowledge": bool(self.knowledge.targets)}
        self.lock = threading.Lock()
        self.session = None

    def probe(self, trace):
        hello = {"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {
            "protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": {"name": "iq-anatomy", "version": "1"}}}
        status, headers, body = self.plain(trace, ENDPOINT, hello)
        challenge = headers.get("WWW-Authenticate", "")
        trace[-1]["response"]["WWW-Authenticate"] = challenge
        match = re.search(r'resource_metadata="([^"]+)"', challenge)
        if status != 401 or not match:
            raise Problem(f"Expected HTTP 401 with a resource_metadata challenge; received HTTP {status}.")
        if match.group(1) != METADATA:
            raise Problem("The challenge points to unexpected resource metadata; it was not followed.")
        status, _, metadata = self.plain(trace, METADATA)
        if status != 200 or not isinstance(metadata, dict) or metadata.get("resource") != ENDPOINT:
            raise Problem("The protected-resource metadata does not describe this endpoint.")
        return {"challenge": challenge, "metadata": metadata}

    def plain(self, trace, url, payload=None):
        headers = {"Accept": "application/json, text/event-stream" if payload else "application/json"}
        if payload is not None:
            headers["Content-Type"] = "application/json"
        entry = {"request": {"method": "POST" if payload is not None else "GET", "url": url, "body": payload, "headers": headers}}
        trace.append(entry)
        request = urllib.request.Request(url, method=entry["request"]["method"], headers=headers,
                                         data=json.dumps(payload).encode() if payload is not None else None)
        start = time.monotonic()
        try:
            try:
                res = urllib.request.build_opener(NoRedirect()).open(request, timeout=60)
            except urllib.error.HTTPError as error:
                res = error
            with res:
                status, mime, raw = res.status, res.headers.get("Content-Type", ""), res.read(200_001)
                found = {k: res.headers.get(k) for k in ("WWW-Authenticate",) if res.headers.get(k)}
        except OSError as error:
            raise Problem(f"Work IQ connection failed: {error}") from error
        text = raw[:200_000].decode("utf-8", errors="replace")
        try:
            body = json.loads(text) if text.strip() else None
        except ValueError:
            body = text[:2000]
        entry["response"] = {"http": status, "contentType": mime, "ms": round((time.monotonic() - start) * 1000),
                             "body": safe(body)}
        return status, found, body

    def rpc(self, trace, frame, session=None, protocol=PROTOCOL):
        return exchange(self.auth, trace, ENDPOINT, {"jsonrpc": "2.0", **frame}, audience=None, rpc=True,
                        session=session, protocol=protocol)

    def connect(self, trace):
        self.session = None
        hello, _, issued = self.rpc(trace, {"id": 1, "method": "initialize", "params": {
            "protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": {"name": "iq-anatomy", "version": "1"}}})
        result = hello["result"]
        if result.get("protocolVersion") not in PROTOCOLS or "tools" not in result.get("capabilities", {}):
            raise Problem("Work IQ did not negotiate a supported MCP version with the tools capability.")
        protocol = result["protocolVersion"]
        self.rpc(trace, {"method": "notifications/initialized"}, issued, protocol)
        self.session = {"id": issued, "protocol": protocol, "seq": 1, "tools": None}

    def send(self, trace, method, params=None):
        self.session["seq"] += 1
        frame = {"id": self.session["seq"], "method": method, **({"params": params} if params is not None else {})}
        body, _, _ = self.rpc(trace, frame, self.session["id"], self.session["protocol"])
        return body["result"]

    def catalog(self, trace):
        if self.session["tools"] is None:
            tools, cursor = [], None
            for _ in range(10):
                result = self.send(trace, "tools/list", {"cursor": cursor} if cursor else None)
                if not isinstance(result.get("tools"), list):
                    raise Problem("Work IQ did not return a tool list.")
                tools += result["tools"]
                cursor = result.get("nextCursor")
                if not cursor:
                    break
            else:
                raise Problem("The tool list did not end within ten pages.")
            self.session["tools"] = {t.get("name"): t for t in tools if isinstance(t, dict)}
        return self.session["tools"]

    @staticmethod
    def readable(tool):
        notes = tool.get("annotations") or {}
        if tool.get("name") in WRITES or notes.get("destructiveHint") is True or notes.get("readOnlyHint") is False:
            return False
        return notes.get("readOnlyHint") is True or tool.get("name") in READS

    def call(self, trace, name, arguments, delegate=False):
        tool = self.catalog(trace).get(name)
        if tool is None:
            raise Problem(f"This tenant's Work IQ catalog does not advertise {name}.")
        if not self.readable(tool) and not (delegate and name == DELEGATION):
            raise Problem(f"{name} can change Microsoft 365 data. This analyser only calls read-only tools.")
        accepted = (tool.get("inputSchema") or {}).get("properties")
        if isinstance(accepted, dict):
            arguments = {k: v for k, v in arguments.items() if k in accepted}
        return self.send(trace, "tools/call", {"name": name, "arguments": arguments})

    @staticmethod
    def download(trace, url, headers):
        entry = {"request": {"method": "GET", "url": safe(url), "body": None,
                             "headers": {k: "[redacted]" if k == "Authorization" else v for k, v in headers.items()}}}
        trace.append(entry)
        start = time.monotonic()
        try:
            try:
                res = urllib.request.build_opener(NoRedirect()).open(
                    urllib.request.Request(url, headers=headers), timeout=60)
            except urllib.error.HTTPError as error:
                res = error
            with res:
                status, mime, location = res.status, res.headers.get("Content-Type", ""), res.headers.get("Location")
                raw = res.read(ARTIFACT_LIMIT + 1)
        except OSError as error:
            raise Problem(f"The skill package download failed: {error}") from error
        entry["response"] = {"http": status, "contentType": mime, "ms": round((time.monotonic() - start) * 1000),
                             "bytes": len(raw), **({"Location": safe(location)} if location else {})}
        if len(raw) > ARTIFACT_LIMIT:
            raise Problem("The skill package exceeds the 4 MB display limit.")
        return status, mime, raw, location

    def agent_card(self, trace):
        status, _, metadata = self.plain(trace, A2A_METADATA)
        if status != 200 or not isinstance(metadata, dict) or metadata.get("resource") != A2A:
            raise Problem("The A2A protected-resource metadata does not describe the Work IQ A2A endpoint.")
        with self.lock:
            self.auth.sign_in()
        card, _, _ = exchange(self.auth, trace, A2A_CARD, audience=None)
        return {"metadata": metadata, "card": card}

    def skill(self, trace, intent, selected):
        if selected is not None and (not isinstance(selected, str) or len(selected) > 300):
            raise Problem("Choose a discovered skill.")
        if not self.skills or (selected and all(s["identifier"] != selected for s in self.skills)):
            self.run(trace, "discover", {"text": intent})
        with self.lock:
            chosen = next((s for s in self.skills if s["identifier"] == selected), None) if selected else (
                self.skills[0] if self.skills else None)
            listed = self.public_skills()
        if chosen is None:
            raise Problem("That skill was not returned by discovery for this intent." if selected else
                          "Work IQ discovery returned no skill reference for this intent.")
        return {**self.artifact(trace, chosen["url"]), "skill": {k: chosen[k] for k in ("identifier", "name", "summary")},
                "skills": listed}

    def public_skills(self):
        # Package links stay in the helper: the browser chooses a skill by identifier only.
        return [{k: s[k] for k in ("identifier", "name", "summary")} for s in self.skills]

    def artifact(self, trace, url):
        status, mime, raw, location = self.download(trace, url, {"Authorization": "Bearer " + self.auth.get(),
                                                                "Accept": "*/*"})
        if status in (301, 302, 303, 307, 308) and location:
            target = urllib.parse.urljoin(url, location)
            if urllib.parse.urlsplit(target).scheme != "https":
                raise Problem("The skill package redirect is not HTTPS; it was not followed.")
            # The Work IQ token stays with Work IQ; a redirect target receives no authorization.
            status, mime, raw, _ = self.download(trace, target, {"Accept": "*/*"})
        response = trace[-1]["response"]
        text = raw.decode("utf-8", errors="replace")
        if status != 200:
            try:
                response["body"] = safe(json.loads(text))
            except ValueError:
                response["body"] = safe(text[:2000])
            raise Problem(f"Work IQ returned HTTP {status} for this skill reference.")
        result = {"contentType": mime, "sizeBytes": len(raw)}
        if raw[:4] == b"PK\x03\x04" or "zip" in mime.lower():
            result["files"] = unpack(raw)
            response["body"] = {"files": [{"name": f["name"], "size": f["size"]} for f in result["files"]]}
        elif "json" in mime.lower():
            try:
                result["json"] = response["body"] = safe(json.loads(text))
            except ValueError as error:
                raise Problem("Work IQ labelled the skill package JSON, but it is not valid JSON.") from error
        else:
            result["text"] = text[:200_000]
            response["body"] = safe(text[:2000])
        return {"artifact": result}

    def run(self, trace, action, args):
        if action == "challenge":
            return self.probe(trace)
        if action == "token":
            with self.lock:
                switch = args.get("switch") is True
                if switch:
                    self.session = None
                    self.plugins = []
                    self.skills = []
                claims = self.auth.sign_in(switch=switch)
            fields = ("name", "preferred_username", "upn", "tid", "aud", "azp", "appid", "scp", "exp")
            return {"claims": {k: claims[k] for k in fields if k in claims}}
        if action == "a2a":
            return self.agent_card(trace)
        text = args.get("text", "")
        if action in ("retrieve", "ask", "paths", "fetch", "untrusted", "discover", "skill", "plugin-query") and (
                not isinstance(text, str) or not 1 <= len(text.strip()) <= 2000):
            raise Problem("Enter text of 1 to 2000 characters.")
        if action == "skill":
            return self.skill(trace, text.strip(), args.get("skill") or None)
        if action == "plugin-query":
            if len(text.strip()) > 400:
                raise Problem("Enter a Foundry question of 1 to 400 characters.")
            if not self.plugins:
                self.run(trace, "discover", {"text": text})
            selected = args.get("plugin")
            with self.lock:
                candidates = [plugin for plugin in self.plugins if plugin["identifier"] == selected] if selected else [
                    plugin for plugin in self.plugins if plugin["allowed"]]
                if len(candidates) != 1:
                    raise Problem("Discover business plugins and choose one enabled Foundry knowledge reference.")
                plugin = candidates[0]
            return {**self.knowledge.query(trace, plugin["reference"], text.strip()), "plugins": self.plugins}
        if action not in ("initialize", "tools", "retrieve", "ask", "agents", "paths", "fetch", "untrusted", "call",
                          "discover"):
            raise Problem("Unknown Work IQ action.")
        if action == "retrieve" and args.get("strategy") not in STRATEGIES:
            raise Problem("Choose the grounding or copilot retrieval strategy.")
        if action in ("fetch", "untrusted") and (not re.fullmatch(r"/[^\s#]{0,1999}", text.strip()) or "://" in text):
            raise Problem("Enter one server-relative entity path that starts with /, such as /me.")
        context = args.get("query")
        if action == "untrusted" and (not isinstance(context, str) or not 1 <= len(context.strip()) <= 400):
            raise Problem("Describe the task in 1 to 400 characters; it opts the fetch into inspection.")
        if action == "call" and (not isinstance(args.get("tool"), str) or not isinstance(args.get("arguments"), dict)):
            raise Problem("Choose a tool and supply its arguments as a JSON object.")
        with self.lock:
            self.auth.sign_in()
            if action == "initialize" or self.session is None:
                self.connect(trace)
            if action == "tools":
                self.session["tools"] = None
                self.catalog(trace)
            elif action == "discover":
                self.plugins, self.skills = [], []
                result = self.call(trace, "discover", {"intent": text.strip(), "top": 10})
                entries = (result.get("structuredContent") or {}).get("entries")
                if not isinstance(entries, list):
                    raise Problem("Work IQ discovery did not return an entries list.")
                for entry in entries:
                    data = entry.get("data") or {}
                    reference = data.get("uri")
                    if (isinstance(reference, dict) and reference.get("$type") == "MicrosoftIQSkillReference"
                            and isinstance(reference.get("url"), str) and ARTIFACT.fullmatch(reference["url"])):
                        self.skills.append({"identifier": entry.get("identifier") or "", "name": entry.get("displayName") or "",
                                            "summary": data.get("summary", ""), "url": reference["url"]})
                        continue
                    if (not isinstance(reference, dict)
                            or reference.get("$type") != "FoundryIQKnowledgeBaseReference"):
                        continue
                    identifier = entry.get("identifier")
                    if not isinstance(identifier, str) or not identifier:
                        raise Problem("Work IQ returned a knowledge reference without an identifier.")
                    self.plugins.append({"identifier": identifier, "name": entry.get("displayName") or
                                         reference.get("knowledgeBaseName") or identifier,
                                         "summary": data.get("summary", ""), "reference": reference,
                                         "allowed": self.knowledge.allows(reference)})
            elif action == "retrieve":
                self.call(trace, "retrieve", {"query": text.strip(), "strategy": args["strategy"]})
            elif action == "ask":
                self.call(trace, "ask", {"question": text.strip()}, delegate=True)
            elif action == "agents":
                self.call(trace, "list_agents", {})
            elif action == "paths":
                self.call(trace, "search_paths", {"query": text.strip()})
            elif action == "fetch":
                self.call(trace, "fetch", {"entityUrls": [text.strip()]})
            elif action == "untrusted":
                accepted = (self.catalog(trace).get("fetch") or {}).get("inputSchema") or {}
                if "query" not in (accepted.get("properties") or {}):
                    raise Problem("This tenant's fetch tool does not advertise query, so inspection cannot be requested.")
                self.call(trace, "fetch", {"entityUrls": [text.strip()], "query": context.strip()})
            elif action == "call":
                self.call(trace, args["tool"], args["arguments"])
        tools = self.session.get("tools") if self.session else None
        return {**({"plugins": self.plugins, "skills": self.public_skills()} if action == "discover" else {}),
                "tools": [{"name": n, "read": self.readable(t), "description": t.get("description", ""),
                           "annotations": t.get("annotations") or {}, "inputSchema": t.get("inputSchema") or {}}
                          for n, t in tools.items()] if tools else None}
