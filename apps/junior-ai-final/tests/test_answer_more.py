"""Spec questions and a spy model (the lesson's Challenge)."""
import pytest

from answer import answer
from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel

EMBEDDER = PracticeEmbedder()
INDEX = build_index("docs", EMBEDDER)

SPEC_QUESTIONS = [
    ("How many seats can I buy for my team?", "seats-and-team-orders#seats-per-course-1"),
    ("What is the minimum order for WELCOME10?", "coupons#current-coupons-1"),
    ("How long does a reset link work?", "login-and-account#forgot-password-1"),
    ("Is there a mobile app?", "course-access#devices-1"),
]


@pytest.mark.parametrize("question, source", SPEC_QUESTIONS)
def test_spec_question_cites_the_right_section(question, source):
    result = answer(question, INDEX, EMBEDDER, PracticeModel())
    assert result["status"] == "answered"
    assert result["citations"][0] == source


class SpyModel:
    """Counts calls, so a test can prove the model was not asked."""

    def __init__(self):
        self.calls = 0

    def ask(self, system, history, max_tokens=300):
        self.calls += 1
        return {"text": "DONT_KNOW", "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


def test_model_is_not_called_when_no_source_matches():
    spy = SpyModel()
    result = answer("xyzzy plugh", INDEX, EMBEDDER, spy)
    assert result["status"] == "no_sources"
    assert spy.calls == 0
