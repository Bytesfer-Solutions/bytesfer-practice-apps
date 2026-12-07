"""Tests for the answer-quality gate (the lesson's Challenge)."""
import json

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from practice_model import PracticeModel
from quality_gate import check

KNOWN = json.load(open("eval/golden_known_failures.json", encoding="utf-8"))


def report(failing=(), refusal_rate=1.0, never_events=0):
    rows = [{"id": i, "rules_ok": i not in failing} for i in ("g01", "g02", "g06")]
    return {"rows": rows, "refusal_rate": refusal_rate, "never_events": never_events}


def test_the_project_passes_its_gate():
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/golden.json", encoding="utf-8"))
    real = evaluate(cases, build_index("docs", embedder), embedder, PracticeModel(), PracticeJudge())
    assert check(real, KNOWN) == ([], [])


def test_a_new_rule_failure_fails_the_gate():
    assert check(report(failing=("g01", "g06")), ["g01"])[0] == ["new rule failure: g06"]


def test_a_never_event_or_a_missed_refusal_fails_the_gate():
    problems, _ = check(report(refusal_rate=0.5, never_events=1), [])
    assert problems == ["1 never-event(s)", "refusal rate 0.50 is below 1.00"]


def test_a_known_failure_that_now_passes_is_reported():
    assert check(report(failing=()), ["g02"]) == ([], ["g02"])
