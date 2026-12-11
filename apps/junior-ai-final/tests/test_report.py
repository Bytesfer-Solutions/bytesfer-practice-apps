"""Tests for the report's metrics, and the spec's targets as a test (the lesson's Challenge)."""
import json

from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel
from report import TARGETS, first_relevant_rank, mean_reciprocal_rank, recall_at_k, run


def test_first_relevant_rank():
    assert first_relevant_rank(["a", "b", "c"], ["b"]) == 2
    assert first_relevant_rank(["a", "b", "c"], ["x"]) is None


def test_recall_at_k_counts_hits_within_k():
    assert recall_at_k([1, 2, 4, None], 3) == 0.5


def test_mean_reciprocal_rank_by_hand():
    # (1/1 + 1/2 + 1/4 + 0) / 4 = 0.4375
    assert mean_reciprocal_rank([1, 2, 4, None]) == 0.4375


def test_the_help_desk_meets_the_spec_targets():
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/questions.json", encoding="utf-8"))
    report = run(cases, build_index("docs", embedder), embedder, PracticeModel())
    for name, target in TARGETS.items():
        assert report[name] >= target, f"{name} is {report[name]:.2f}, the spec needs {target}"
