"""Tests for grounded answers, with the practice model and small fake models."""
import pytest

from answer import DONT_KNOW, FAILED, answer
from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel

EMBEDDER = PracticeEmbedder()


@pytest.fixture(scope="module")
def index():
    return build_index("docs", EMBEDDER)


class FixedModel:
    """A fake model that always gives the same reply, to test how answer() handles it."""

    def __init__(self, text):
        self.text = text

    def ask(self, system, history, max_tokens=300):
        return {"text": self.text, "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


class BrokenModel:
    def ask(self, system, history, max_tokens=300):
        raise TimeoutError("the model did not answer in time")


def test_refund_question_is_answered_from_the_refund_rule(index):
    result = answer("Can I get a refund after 10 days?", index, EMBEDDER, PracticeModel())
    assert result["status"] == "answered"
    assert "within 7 days" in result["answer"]
    assert result["citations"] == ["refunds#who-can-get-a-refund-1"]


def test_question_outside_the_documents_gets_dont_know(index):
    result = answer("Do you offer placement support?", index, EMBEDDER, PracticeModel())
    assert result["answer"] == DONT_KNOW
    assert result["citations"] == []


def test_reply_without_a_citation_is_rejected(index):
    model = FixedModel("Refunds are possible within 30 days.")
    result = answer("Can I get a refund?", index, EMBEDDER, model)
    assert (result["status"], result["answer"]) == ("rejected", DONT_KNOW)


def test_reply_citing_a_source_it_was_not_given_is_rejected(index):
    model = FixedModel("Refunds are possible within 30 days. [refunds#special-offer-1]")
    result = answer("Can I get a refund?", index, EMBEDDER, model)
    assert result["status"] == "rejected"


def test_model_timeout_gives_the_failure_reply(index):
    result = answer("Can I get a refund?", index, EMBEDDER, BrokenModel())
    assert (result["status"], result["answer"]) == ("model_error", FAILED)
