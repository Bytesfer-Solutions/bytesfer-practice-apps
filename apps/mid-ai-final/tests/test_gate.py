"""Tests for the release gate's decision (the lesson's Challenge)."""
from eval_gate import check


def report(recall=1.0, refusals=1.0, failing=()):
    rows = [{"question": q, "ok": False} for q in failing] + [{"question": "fine", "ok": True}]
    return {"recall_at_k": recall, "refusal_rate": refusals, "rows": rows}


def test_known_failures_alone_pass_the_gate():
    assert check(report(failing=["A"]), ["A"]) == ([], [])


def test_a_new_failure_fails_the_gate():
    problems, _ = check(report(failing=["A", "B"]), ["A"])
    assert problems == ["new failure: B"]


def test_a_missed_target_fails_the_gate_even_without_new_failures():
    problems, _ = check(report(recall=0.8), [])
    assert problems == ["recall_at_k 0.80 is below 0.9"]


def test_a_known_failure_that_now_passes_is_reported():
    problems, fixed = check(report(), ["A"])
    assert (problems, fixed) == ([], ["A"])
