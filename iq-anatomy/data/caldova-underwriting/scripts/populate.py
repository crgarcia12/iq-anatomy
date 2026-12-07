"""Publish Caldova underwriting policies to their dedicated Foundry IQ knowledge base."""

import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "caldova-hr" / "scripts"))
from populate import Problem, SearchClient, definitions, documents, load_target, populate

OWNER = "Managed by IQ Anatomy Caldova underwriting data package."
SEMANTIC = "underwriting-semantic"
TOPIC = "Caldova coastal warehouse and lithium-battery underwriting, approvals, evidence, deductibles, and exceptions."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", type=Path, default=ROOT / "target.json")
    parser.add_argument("--check", action="store_true", help="Validate local policies without Azure access.")
    args = parser.parse_args()
    target = load_target(args.target)
    docs = documents(ROOT / "documents", prefix="UW")
    options = {"owner": OWNER, "semantic": SEMANTIC, "topic": TOPIC}
    if args.check:
        definitions(target, **options)
        print(f"Validated {len(docs)} underwriting policies. Target: {target['knowledge_base']}")
        return
    populate(SearchClient(target), docs, **options)


if __name__ == "__main__":
    try:
        main()
    except (Problem, OSError, ValueError) as error:
        sys.exit(f"Caldova underwriting: {error}")
