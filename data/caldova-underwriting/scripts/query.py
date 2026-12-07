"""Retrieve Caldova underwriting evidence or verify the underwriting demonstration questions."""

import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "caldova-hr" / "scripts"))
from query import Problem, SearchClient, load_target, retrieve, verify, wait_for_index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("question", nargs="?")
    parser.add_argument("--target", type=Path, default=ROOT / "target.json")
    parser.add_argument("--verify", action="store_true", help="Check retrieved policy IDs, provenance, and facts.")
    parser.add_argument("--wait", type=int, default=0, metavar="SECONDS")
    args = parser.parse_args()
    if args.verify == bool(args.question):
        parser.error("Provide either a question or --verify.")
    if args.wait < 0:
        parser.error("--wait must not be negative.")
    client = SearchClient(load_target(args.target))
    if args.wait:
        wait_for_index(client, args.wait, folder=ROOT / "documents")
    if args.verify:
        verify(client, json.loads((ROOT / "questions.json").read_text(encoding="utf-8")))
    else:
        print(json.dumps(retrieve(client, args.question), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (Problem, OSError, ValueError) as error:
        sys.exit(f"Caldova underwriting: {error}")
