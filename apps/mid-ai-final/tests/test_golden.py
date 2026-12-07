"""The golden set is data, and data needs tests (the lesson's Challenge)."""
import json
from pathlib import Path

CASES = json.loads(Path("eval/golden.json").read_text(encoding="utf-8"))
DOCS = " ".join(p.read_text(encoding="utf-8") for p in Path("docs").glob("*.md"))
KINDS = {"rule", "process", "safety", "refuse"}


def test_ids_are_unique():
    ids = [c["id"] for c in CASES]
    assert len(ids) == len(set(ids))


def test_every_case_has_a_known_kind():
    assert {c["kind"] for c in CASES} <= KINDS


def test_answerable_cases_have_facts_and_refuse_cases_have_none():
    for case in CASES:
        assert bool(case["facts"]) == (case["kind"] != "refuse"), case["id"]


def test_every_fact_is_in_the_documents_word_for_word():
    for case in CASES:
        for fact in case["facts"]:
            assert fact in DOCS, f"{case['id']}: {fact!r} is not in the documents"


def test_the_set_has_at_least_two_refuse_cases():
    assert sum(c["kind"] == "refuse" for c in CASES) >= 2
