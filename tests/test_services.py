import io
import os
import unittest
from unittest import mock

import fabric
import foundry
import microsoftiq
import webiq
import wire
from wire import Problem

TENANT, OTHER = "22222222-2222-4222-8222-222222222222", "11111111-1111-4111-8111-111111111111"
WORKSPACE, ONTOLOGY, GRAPH = ("00000000-0000-4000-8000-00000000000%d" % n for n in (1, 2, 3))


class Reply(io.BytesIO):
    def __init__(self, status, body, mime="application/json"):
        super().__init__(body.encode())
        self.status, self.headers = status, {"Content-Type": mime}


class WebIQTests(unittest.TestCase):
    def test_key_is_read_from_the_environment_sent_only_as_x_apikey_and_never_traced(self):
        with self.assertRaisesRegex(Problem, "environment variable"):
            webiq.WebIQ({"key_env": "sk-pasted-key"}, None)
        item = webiq.WebIQ({"key_env": "WEBIQ_TEST_KEY"}, None)
        sent, trace = [], []

        def open_(request, timeout):
            sent.append(request)
            return Reply(200, '{"webResults": [], "echo": "key-123"}')

        with mock.patch.object(wire.urllib.request, "build_opener", return_value=mock.Mock(open=open_)):
            with mock.patch.dict(os.environ, {"WEBIQ_TEST_KEY": ""}), self.assertRaisesRegex(Problem, "WEBIQ_TEST_KEY"):
                item.run(trace, "web", {"text": "battery storage"})
            self.assertEqual(sent, [])
            with mock.patch.dict(os.environ, {"WEBIQ_TEST_KEY": "key-123"}):
                item.run(trace, "web", {"text": "battery storage"})
        self.assertEqual(sent[0].get_header("X-apikey"), "key-123")
        self.assertIsNone(sent[0].get_header("Authorization"))
        self.assertEqual(trace[0]["request"]["headers"]["x-apikey"], "[redacted]")
        self.assertNotIn("key-123", str(trace))
        self.assertNotIn("key-123", str(item.public))

    def test_the_refusal_is_returned_as_evidence_not_as_the_helper_error_field(self):
        refusal = {"errorCode": "AuthNoToken", "errorCategory": "UserError"}
        with mock.patch.object(webiq, "anonymous", return_value=(401, refusal)):
            result = webiq.WebIQ({}, None).run([], "challenge", {})
        self.assertEqual(result, {"status": 401, "refusal": refusal})

    def test_a_scoped_tool_call_needs_the_scope_arguments_to_be_advertised(self):
        item = webiq.WebIQ({"scopes": ["approved-sources"]}, None)
        item.session = {"id": None, "protocol": "2025-06-18", "seq": 1}
        catalog = {"tools": [{"name": "web", "inputSchema": {"properties": {"query": {"type": "string"}}}}]}
        with mock.patch.object(item, "rpc", return_value=({"result": catalog}, 200, None)) as rpc:
            with self.assertRaisesRegex(Problem, "scopeName, failOnMissingScope; nothing was sent"):
                item.run([], "mcp-call", {"tool": "web", "text": "battery storage", "scope": "approved-sources"})
            self.assertEqual([call.args[1]["method"] for call in rpc.call_args_list], ["tools/list"])
            item.run([], "mcp-call", {"tool": "web", "text": "battery storage"})
        self.assertEqual(rpc.call_args.args[1]["params"], {"name": "web", "arguments": {"query": "battery storage"}})

    def test_auto_sends_only_a_listed_answer_type_filter(self):
        item = webiq.WebIQ({}, None)
        question = "Is 25 December 2026 a public holiday in the Netherlands?"
        with mock.patch.object(item, "search") as search:
            item.run([], "auto", {"text": question, "filter": "calendar"})
            self.assertEqual(search.call_args.args[2]["responseFilter"], ["calendar"])
            item.run([], "auto", {"text": question})
            self.assertNotIn("responseFilter", search.call_args.args[2])
            with self.assertRaisesRegex(Problem, "answer type"):
                item.run([], "auto", {"text": question, "filter": "images"})
            self.assertEqual(search.call_count, 2)


class StreamTests(unittest.TestCase):
    def test_events_keep_their_order_join_data_lines_and_count_heartbeats(self):
        text = (': heartbeat\n\n'
                'event: retrieval.started\ndata: {"requestId": "r1"}\n\n'
                'event: references.completed\ndata: [{"id": "0",\ndata:  "citationUrl": "https://demo/docs/1"}]\n\n'
                ': heartbeat\r\n\r\n'
                'event: response.completed\ndata: {"statusCode": 206}\n\n')
        parsed, beats = wire.events(text)
        self.assertEqual([e["event"] for e in parsed], ["retrieval.started", "references.completed", "response.completed"])
        self.assertEqual(parsed[1]["data"], [{"id": "0", "citationUrl": "https://demo/docs/1"}])
        self.assertEqual(beats, 2)

    def test_a_json_reply_is_reported_and_the_token_never_reaches_the_trace(self):
        auth, url = mock.Mock(get=lambda audience: "tok-123"), "https://demo.search.windows.net/knowledgebases/kb/retrieve"
        replies = [Reply(400, '{"error": {"message": "Unsupported version"}}'), Reply(200, '{"response": []}'),
                   Reply(200, 'event: response.completed\ndata: {"echo": "tok-123"}\n\n', "text/event-stream; charset=utf-8")]
        trace = []
        with mock.patch.object(wire.urllib.request, "build_opener",
                               return_value=mock.Mock(open=lambda request, timeout: replies.pop(0))):
            for message in ("HTTP 400: Unsupported version", "JSON, not an event stream"):
                with self.assertRaisesRegex(Problem, message):
                    wire.stream(auth, trace, url, {})
            parsed = wire.stream(auth, trace, url, {})
        self.assertEqual(parsed, [{"event": "response.completed", "data": {"echo": "[redacted]"}}])
        self.assertEqual(trace[-1]["request"]["headers"]["Authorization"], "[redacted]")
        self.assertNotIn("tok-123", str(trace))

    def test_a_stream_succeeds_only_when_it_ends_with_response_completed(self):
        item = foundry.Knowledge({"endpoint": "https://demo.search.windows.net", "kb": "kb", "documents": "docs",
                                  "ontology": "onto"}, None)
        ask = {"question": "What are the names of the two demo tables?"}
        for received, message in (([{"event": "retrieval.started"}, {"event": "error", "data": {}}], "terminal error"),
                                  ([{"event": "retrieval.started"}], "without response.completed")):
            with mock.patch.object(foundry, "stream", return_value=received), self.assertRaisesRegex(Problem, message):
                item.run([], "stream", ask)
        with mock.patch.object(foundry, "stream", return_value=[{"event": "response.completed", "data": {}}]) as sent:
            item.run([], "stream", ask)
        params = sent.call_args.args[3]["knowledgeSourceParams"]
        self.assertEqual([(p["knowledgeSourceName"], p.get("alwaysQuerySource"), p.get("neverQuerySource")) for p in params],
                         [("docs", True, None), ("onto", None, True)])


class DiscoveryTests(unittest.TestCase):
    def test_discovery_asks_onelake_about_the_configured_item_with_a_storage_token(self):
        item = fabric.Fabric({"demo": {"label": "Demo", "workspaceName": "W", "ontologyName": "O", "workspace": WORKSPACE,
                                       "ontology": ONTOLOGY, "questions": ["Which assets?"]}}, None)
        replies, calls = [{"items": []}, {"items": [{"engines": []}]}], []

        def send(auth, trace, url, payload=None, **options):
            calls.append((url, payload, options.get("audience")))
            return replies.pop(0), 200, None

        with mock.patch.object(fabric, "exchange", send):
            with self.assertRaisesRegex(Problem, "did not return the addressed item"):
                item.run([], "discover", {"ontology": "demo"})
            item.run([], "discover", {"ontology": "demo"})
        self.assertEqual(calls[-1], (f"https://onelake.table.fabric.microsoft.com/api/v2/{WORKSPACE}/{ONTOLOGY}/endpoints",
                                     None, "https://storage.azure.com/"))


class GraphQueryTests(unittest.TestCase):
    def test_only_bounded_reads_are_sent_and_a_running_query_resumes_with_its_token(self):
        for text in ("MATCH (n) DETACH DELETE n LIMIT 1", "MATCH (n) RETURN n", "MATCH (n) RETURN n LIMIT 101",
                     "RETURN 1 LIMIT 1"):
            with self.assertRaises(Problem):
                fabric.graph_query(text)
        item = fabric.Fabric({"demo": {"label": "Demo", "workspaceName": "W", "ontologyName": "O", "workspace": WORKSPACE,
                                       "ontology": ONTOLOGY, "graph": GRAPH, "questions": ["Which assets?"]}}, None)
        replies = [{"status": {"code": "02000"}, "result": {"kind": "TABLE", "columns": [], "data": [], "nextPage": "a/b+c="}},
                   {"status": {"code": "00000"}, "result": {"kind": "TABLE", "columns": [], "data": [{"n": 1}]}}]
        calls = []

        def send(auth, trace, url, payload=None, **options):
            calls.append((url, payload, options.get("audience")))
            return replies.pop(0), 200, None

        with mock.patch.object(fabric, "exchange", send), mock.patch.object(fabric.time, "sleep"):
            item.run([], "graph", {"ontology": "demo", "gql": "MATCH (n) RETURN n LIMIT 5"})
        self.assertEqual(calls[1][0], calls[0][0] + "&continuationToken=a%2Fb%2Bc%3D")
        self.assertEqual(calls[0][1], calls[1][1])
        self.assertEqual({call[2] for call in calls}, {wire.FABRIC_API})


class MicrosoftIQTests(unittest.TestCase):
    def test_reads_wait_for_the_demo_tenant_and_reject_unsafe_section_paths(self):
        auth = mock.Mock(**{"run.return_value": {"tenantId": OTHER, "user": {"type": "user", "name": "admin"}}})
        item = microsoftiq.MicrosoftIQ({"tenant": TENANT}, auth)
        with mock.patch.object(microsoftiq, "exchange") as send, self.assertRaisesRegex(Problem, "demo tenant"):
            item.run([], "retrieve", {"text": "coastal warehouse"})
        send.assert_not_called()
        self.assertEqual(microsoftiq.quoted("Caldova/Property Risk?/_context"), "Caldova/Property%20Risk%3F/_context")
        for path in ("Caldova/../Other", "Caldova//Risk", ""):
            with self.assertRaises(Problem):
                microsoftiq.quoted(path)


if __name__ == "__main__":
    unittest.main()
