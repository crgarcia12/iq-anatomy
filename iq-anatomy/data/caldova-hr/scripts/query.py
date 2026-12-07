"""Retrieve Caldova HR source evidence or check the package's demo questions."""

import argparse
import json
from pathlib import Path
import sys
import time

from populate import Problem, ROOT, SearchClient, load_target


def retrieve(client, question):
    if not question.strip() or len(question) > 400:
        raise Problem("Enter a question of 1 to 400 characters.")
    target = client.target
    result = client.request("POST", f"/knowledgebases/{target['knowledge_base']}/retrieve", {
        "intents": [{"type": "semantic", "search": question}],
        "retrievalReasoningEffort": {"kind": "minimal"},
        "outputMode": "extractiveData", "includeActivity": True,
        "maxRuntimeInSeconds": 60, "maxOutputDocuments": 5,
        "knowledgeSourceParams": [{
            "knowledgeSourceName": target["knowledge_source"], "kind": "searchIndex",
            "alwaysQuerySource": True, "failOnError": True,
            "includeReferences": True, "includeReferenceSourceData": True}],
    })
    if not all(isinstance(result.get(field), list) for field in ("response", "references", "activity")):
        raise Problem("Retrieval did not return response, references, and activity lists.")
    if any(activity.get("error") for activity in result["activity"]):
        raise Problem("Retrieval activity reported an error: " + json.dumps(result["activity"]))
    if not any(part.get("text") for message in result["response"] for part in message.get("content", [])):
        raise Problem("The knowledge base returned no grounding text.")
    return result


def verify(client, cases):
    failures = []
    for case in cases:
        if case["expected_policy"] is None:
            print(f"Manual agent check: {case['question']}\n  {case['answer_guidance']}", flush=True)
            continue
        result = retrieve(client, case["question"])
        activities = {str(item["id"]): item for item in result["activity"] if "id" in item}
        references = [ref for ref in result["references"]
                      if (activities.get(str(ref.get("activitySource"))) or {}).get("knowledgeSourceName")
                      == client.target["knowledge_source"]]
        evidence = [ref.get("sourceData") or {} for ref in references]
        policy_text = "\n".join(item.get("content", "") for item in evidence
                                if item.get("policy_id") == case["expected_policy"])
        missing = [text for text in case["expected_text"] if text.lower() not in policy_text.lower()]
        if not policy_text or missing:
            failures.append(case["question"])
            print(f"FAIL {case['expected_policy']}: {case['question']} (missing evidence: {missing})", flush=True)
        else:
            print(f"PASS {case['expected_policy']}: {case['question']}", flush=True)
    if failures:
        raise Problem(f"{len(failures)} evidence checks failed.")
    print("All expected policy references and facts were retrieved. Agent answer quality is a separate check.")


def wait_for_index(client, timeout, *, folder=ROOT / "documents"):
    deadline = time.monotonic() + timeout
    expected = {path.stem for path in folder.glob("*.md")}
    if not expected:
        raise Problem("No local policy documents found.")
    while True:
        result = client.request("POST", f"/indexes/{client.target['index']}/docs/search",
                                {"search": "*", "select": "id", "top": 1000})
        found = {item["id"] for item in result.get("value", [])}
        if found == expected and not result.get("@odata.nextLink"):
            return
        if time.monotonic() >= deadline:
            raise Problem(f"Index is not synchronized. Missing: {sorted(expected - found)}; unexpected: {sorted(found - expected)}")
        time.sleep(2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("question", nargs="?")
    parser.add_argument("--target", type=Path, default=ROOT / "target.json")
    parser.add_argument("--verify", action="store_true", help="Check expected policy references for the demo questions.")
    parser.add_argument("--wait", type=int, default=0, metavar="SECONDS", help="Wait for uploaded document IDs to become searchable.")
    args = parser.parse_args()
    if args.verify == bool(args.question):
        parser.error("Provide either a question or --verify.")
    if args.wait < 0:
        parser.error("--wait must not be negative.")
    client = SearchClient(load_target(args.target))
    if args.wait:
        wait_for_index(client, args.wait)
    if args.verify:
        verify(client, json.loads((ROOT / "questions.json").read_text(encoding="utf-8")))
    else:
        print(json.dumps(retrieve(client, args.question), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (Problem, OSError, ValueError) as error:
        sys.exit(f"Caldova HR: {error}")
