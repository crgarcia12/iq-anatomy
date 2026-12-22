"""Shared, user-authenticated Azure transport. No credentials enter a browser trace."""

import json
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request

PROTOCOL = "2025-06-18"
SEARCH = "https://search.azure.com"
FABRIC = "https://analysis.windows.net/powerbi/api"
FABRIC_API = "https://api.fabric.microsoft.com"
REDACT = re.compile(r"^(?:apiKey|accessToken|token|connectionString|accountKey|clientSecret|"
                    r"applicationSecret|credentials|sasToken|encryptionKey)$", re.I)


class Problem(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never forward a user's authorization to a redirect target.


def safe(value):
    if isinstance(value, dict):
        return {k: ("[redacted]" if v is not None and REDACT.fullmatch(k) else safe(v))
                for k, v in value.items()}
    if isinstance(value, list):
        return [safe(v) for v in value]
    if isinstance(value, str):
        return re.sub(r"(?i)([?&]sig=)[^&\s\"'<>]+", r"\1[redacted]", value)
    return value


class SignIn:
    def __init__(self):
        self.lock = threading.Lock()
        self.tokens = {}

    def run(self, *args):
        az = shutil.which("az")
        if not az:
            raise Problem("Install Azure CLI and sign in with az login to run live queries.")
        try:
            proc = subprocess.run([az, *args, "--only-show-errors", "-o", "json"],
                                  capture_output=True, text=True, encoding="utf-8", timeout=40)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise Problem("Azure CLI could not complete the sign-in check.") from exc
        if proc.returncode:
            raise Problem("Azure CLI could not get the current user's credentials. Check az login.")
        try:
            return json.loads(proc.stdout)
        except ValueError as exc:
            raise Problem("Azure CLI returned invalid JSON.") from exc

    def get(self, audience, refresh=False):
        with self.lock:
            token, expires = self.tokens.get(audience, ("", 0))
            if refresh or time.time() + 180 >= expires:
                account = self.run("account", "show")
                if account.get("user", {}).get("type") != "user":
                    raise Problem("Use an Azure CLI user sign-in, not an application identity.")
                reply = self.run("account", "get-access-token", "--subscription", account["id"],
                                 "--resource", audience)
                if not reply.get("accessToken") or not reply.get("expires_on"):
                    raise Problem("Azure CLI did not return a usable, expiring token.")
                token = reply["accessToken"]
                self.tokens[audience] = token, int(reply["expires_on"])
            return token


def decode(text, mime, rpc_id):
    if not text:
        return None
    if "text/event-stream" not in mime:
        return json.loads(text)
    for event in re.split(r"\r?\n\r?\n", text):
        data = "\n".join(line[5:].removeprefix(" ") for line in event.splitlines()
                         if line.startswith("data:"))
        if data:
            msg = json.loads(data)
            if (isinstance(msg, dict) and type(msg.get("id")) is type(rpc_id)
                    and msg.get("id") == rpc_id and ("result" in msg or "error" in msg)):
                return msg
    raise ValueError("SSE stream ended without the matching JSON-RPC response")


def anonymous(trace, url, payload=None):
    """Send one request without credentials, to show a service's own authentication challenge."""
    headers = {"Accept": "application/json"}
    if payload is not None:
        headers["Content-Type"] = "application/json"
    entry = {"request": {"method": "GET" if payload is None else "POST", "url": url, "body": payload, "headers": headers}}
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
            seen = {k: res.headers.get(k) for k in ("WWW-Authenticate",) if res.headers.get(k)}
    except OSError as error:
        raise Problem(f"Connection failed: {error}") from error
    text = raw[:200_000].decode("utf-8", errors="replace")
    try:
        body = json.loads(text) if text.strip() else None
    except ValueError:
        body = text[:2000]
    entry["response"] = {"http": status, "contentType": mime, "ms": round((time.monotonic() - start) * 1000),
                         **seen, "body": safe(body)}
    return status, body


def events(text):
    """Split a server-sent event stream into ordered {event, data} records; comments only count heartbeats."""
    parsed, beats = [], 0
    for block in re.split(r"\r?\n\r?\n", text):
        name, data = None, []
        for line in block.splitlines():
            if line.startswith(":"):
                beats += 1
            elif line.startswith("event:"):
                name = line[6:].strip()
            elif line.startswith("data:"):
                data.append(line[5:].removeprefix(" "))
        if name is None and not data:
            continue
        value = "\n".join(data)
        try:
            value = json.loads(value) if value else None
        except ValueError:
            pass
        parsed.append({"event": name or "message", "data": value})
    return parsed, beats


def stream(auth, trace, url, payload, *, audience=SEARCH, source_auth=False):
    """POST with Accept: text/event-stream and read the stream to its end. Returns the parsed events."""
    token = auth.get(audience)
    headers = {"Authorization": "Bearer " + token, "Accept": "text/event-stream", "Content-Type": "application/json"}
    if source_auth:
        headers["x-ms-query-source-authorization"] = token
    private = {"Authorization", "x-ms-query-source-authorization"}
    entry = {"request": {"method": "POST", "url": url, "body": payload,
                         "headers": {k: "[redacted]" if k in private else v for k, v in headers.items()}}}
    trace.append(entry)
    request = urllib.request.Request(url, method="POST", headers=headers, data=json.dumps(payload).encode())
    start = time.monotonic()
    try:
        try:
            res = urllib.request.build_opener(NoRedirect()).open(request, timeout=180)
        except urllib.error.HTTPError as error:
            res = error
        with res:
            status, mime, raw = res.status, res.headers.get("Content-Type", ""), res.read(4_000_001)
    except OSError as error:
        raise Problem(f"Azure connection failed: {error}") from error
    response = entry["response"] = {"http": status, "contentType": mime, "ms": round((time.monotonic() - start) * 1000)}
    if len(raw) > 4_000_000:
        raise Problem("The stream exceeds the 4 MB display limit.")
    text = raw.decode("utf-8", errors="replace").replace(token, "[redacted]")
    if "text/event-stream" not in mime.lower():
        try:
            body = json.loads(text) if text.strip() else None
        except ValueError:
            body = text[:2000]
        response["body"] = safe(body)
        error = body.get("error", body) if isinstance(body, dict) else {}
        message = error.get("message") if isinstance(error, dict) else None
        if not 200 <= status < 300:
            raise Problem(f"HTTP {status}: {message or 'The service rejected the request before streaming.'}")
        raise Problem("The service answered with JSON, not an event stream.")
    parsed, beats = events(text)
    response.update(events=len(parsed), heartbeats=beats, body=safe(parsed))
    return parsed


def exchange(auth, trace, url, payload=None, *, audience=SEARCH, rpc=False, source_auth=False, session=None,
             protocol=PROTOCOL, key_header=None):
    token = auth.get(audience)
    method = "GET" if payload is None else "POST"
    # An API key travels in its own header (key_header); every other caller sends a bearer token.
    headers = {key_header: token} if key_header else {"Authorization": "Bearer " + token}
    headers["Accept"] = "application/json, text/event-stream" if rpc else "application/json"
    if payload is not None:
        headers["Content-Type"] = "application/json"
    if source_auth:
        headers["x-ms-query-source-authorization"] = token
    if rpc and payload["method"] != "initialize":
        headers["MCP-Protocol-Version"] = protocol
        if session:
            headers["Mcp-Session-Id"] = session
    private = {"Authorization", "x-ms-query-source-authorization", "Mcp-Session-Id", key_header}
    entry = {"request": {"method": method, "url": url, "body": payload,
                         "headers": {k: "[redacted]" if k in private else v for k, v in headers.items()}}}
    trace.append(entry)
    request = urllib.request.Request(url, method=method, headers=headers,
                                     data=json.dumps(payload).encode() if payload is not None else None)
    start = time.monotonic()
    try:
        try:
            res = urllib.request.build_opener(NoRedirect()).open(request, timeout=180)
        except urllib.error.HTTPError as error:
            res = error
        with res:
            status, mime = res.status, res.headers.get("Content-Type", "")
            issued = res.headers.get("Mcp-Session-Id")
            seen = {k: res.headers.get(k) for k in ("ETag", "Location", "Retry-After") if res.headers.get(k)}
            raw = res.read(4_000_001)
    except OSError as error:
        raise Problem(f"Azure connection failed: {error}") from error
    response = entry["response"] = {"http": status, "contentType": mime,
                                    "ms": round((time.monotonic() - start) * 1000), **safe(seen)}
    if len(raw) > 4_000_000:
        raise Problem("Response exceeds the 4 MB display limit.")
    text = raw.decode("utf-8", errors="replace").replace(token, "[redacted]")
    if session:
        text = text.replace(session, "[redacted]")
    if issued:
        text = text.replace(issued, "[redacted]")
        response["Mcp-Session-Id"] = "[issued; hidden]"
    try:
        body = decode(text, mime, payload.get("id") if rpc else None)
    except ValueError as error:
        response["body"] = safe(text[:2000])
        raise Problem(f"HTTP {status}: unexpected response format.") from error
    response["body"] = safe(body)
    if not 200 <= status < 300:
        error = body.get("error", body) if isinstance(body, dict) else {}
        message = (error.get("message") or error.get("userMessage") or error.get("errorCode")) if isinstance(error, dict) else error
        raise Problem(f"HTTP {status}: {message or 'The service rejected the request.'}")
    if status == 206:
        raise Problem("Azure returned partial results (HTTP 206). Inspect the response.")
    if rpc and "id" in payload:
        if (not isinstance(body, dict) or body.get("jsonrpc") != "2.0" or
                type(body.get("id")) is not type(payload["id"]) or body["id"] != payload["id"]):
            raise Problem("The JSON-RPC response did not match the request.")
        if "error" in body:
            raise Problem(f"MCP error: {safe(body['error'])}")
        result = body.get("result")
        if not isinstance(result, dict) or result.get("isError"):
            raise Problem("The MCP tool failed. Inspect its returned content.")
    elif rpc and (status != 202 or body is not None):
        raise Problem("Expected HTTP 202 without a JSON-RPC reply for the notification.")
    elif not rpc and not isinstance(body, dict):
        raise Problem("Azure did not return a JSON object.")
    return body, status, issued
