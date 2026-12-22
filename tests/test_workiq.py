import io
import threading
import unittest
import zipfile
from unittest import mock

import workiq
from wire import Problem

LINK = "https://workiq.svc.cloud.microsoft/api/catalogs/artifact-references/Skill_Ref-1"


class Reply(io.BytesIO):
    def __init__(self, status, headers, body=b""):
        super().__init__(body)
        self.status, self.headers = status, headers


def entry(identifier, url):
    return {"identifier": identifier, "displayName": "",
            "data": {"summary": "## Summary\n\nRefer coastal risks.",
                     "uri": {"$type": "MicrosoftIQSkillReference", "url": url}}}


def helper(*entries):
    item = workiq.WorkIQ.__new__(workiq.WorkIQ)
    item.lock = threading.Lock()
    item.auth = mock.Mock(**{"get.return_value": "work-token", "sign_in.return_value": {}})
    item.knowledge = mock.Mock(**{"allows.return_value": False})
    item.plugins, item.skills = [], []
    item.session = {"tools": {"discover": {"name": "discover", "annotations": {"readOnlyHint": True}}}}
    item.call = mock.Mock(return_value={"structuredContent": {"entries": list(entries)}})
    return item


class SkillPackageTests(unittest.TestCase):
    def test_browser_chooses_a_discovered_skill_never_a_link(self):
        item = helper(entry("urn:skill", LINK),
                      entry("urn:foreign", "https://example.com/api/catalogs/artifact-references/Skill"))
        with mock.patch.object(item, "artifact", return_value={"artifact": {}}) as download:
            reply = item.run([], "skill", {"text": "coastal underwriting", "skill": "urn:skill",
                                           "url": "https://example.com/elsewhere"})
        download.assert_called_once_with([], LINK)
        self.assertEqual(reply["skills"], [{"identifier": "urn:skill", "name": "",
                                            "summary": "## Summary\n\nRefer coastal risks."}])
        with self.assertRaisesRegex(Problem, "not returned"):
            item.run([], "skill", {"text": "coastal underwriting", "skill": "urn:other"})

    def test_token_stays_with_work_iq_and_package_text_is_returned(self):
        instructions = "## Instructions\nRefer the risk."
        package = io.BytesIO()
        with zipfile.ZipFile(package, "w") as archive:
            archive.writestr("Referral.md", instructions)
            archive.writestr("logo.png", b"\x89PNG")
        replies = [Reply(302, {"Location": "https://files.example/skill.zip?sig=secret"}),
                   Reply(200, {"Content-Type": "application/zip"}, package.getvalue())]
        sent = []

        def open_(request, timeout):
            sent.append(request)
            return replies.pop(0)

        trace = []
        with mock.patch.object(workiq.urllib.request, "build_opener", return_value=mock.Mock(open=open_)):
            result = helper(entry("urn:skill", LINK)).run(trace, "skill", {"text": "coastal underwriting"})["artifact"]
        self.assertEqual(sent[0].get_header("Authorization"), "Bearer work-token")
        self.assertIsNone(sent[1].get_header("Authorization"))
        self.assertEqual(trace[0]["request"]["headers"]["Authorization"], "[redacted]")
        self.assertNotIn("secret", str(trace))
        self.assertNotIn("work-token", str(trace))
        self.assertEqual(result["files"], [{"name": "Referral.md", "size": len(instructions), "text": instructions},
                                           {"name": "logo.png", "size": 4}])


class ReadOnlyFeatureTests(unittest.TestCase):
    def test_inspection_is_never_requested_through_an_unadvertised_argument(self):
        item = helper()
        fetch = {"name": "fetch", "annotations": {"readOnlyHint": True},
                 "inputSchema": {"properties": {"entityUrls": {"type": "array"}}}}
        item.session["tools"]["fetch"] = fetch
        args = {"text": "/me/messages?$top=3", "query": "Summarize my latest messages"}
        with self.assertRaisesRegex(Problem, "does not advertise query"):
            item.run([], "untrusted", args)
        item.call.assert_not_called()
        fetch["inputSchema"]["properties"]["query"] = {"type": "string"}
        item.run([], "untrusted", args)
        item.call.assert_called_once_with([], "fetch", {"entityUrls": ["/me/messages?$top=3"],
                                                        "query": "Summarize my latest messages"})

    def test_agent_card_token_waits_for_matching_a2a_metadata(self):
        item = helper()
        item.plain = mock.Mock(return_value=(200, {}, {"resource": "https://elsewhere.example/a2a"}))
        with self.assertRaisesRegex(Problem, "A2A"):
            item.run([], "a2a", {})
        item.auth.sign_in.assert_not_called()
        item.auth.get.assert_not_called()

    def test_only_the_ask_plate_calls_ask_despite_its_destructive_annotation(self):
        item = helper()
        del item.call
        ask = {"name": "ask", "annotations": {"readOnlyHint": False, "destructiveHint": True},
               "inputSchema": {"properties": {"question": {"type": "string"}}}}
        item.catalog = mock.Mock(return_value={"ask": ask})
        item.send = mock.Mock(return_value={"content": []})
        with self.assertRaisesRegex(Problem, "read-only"):
            item.run([], "call", {"tool": "ask", "arguments": {"question": "Who approves?"}})
        item.send.assert_not_called()
        item.run([], "ask", {"text": "Who approves?"})
        item.send.assert_called_once_with([], "tools/call", {"name": "ask", "arguments": {"question": "Who approves?"}})


if __name__ == "__main__":
    unittest.main()
