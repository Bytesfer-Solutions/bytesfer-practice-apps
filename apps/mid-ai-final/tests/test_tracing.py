"""Tests for tracing: the right spans, with useful attributes, and never the question's text."""
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from answer import answer
from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel
from tracing import setup_tracing

EXPORTER = InMemorySpanExporter()
setup_tracing(EXPORTER)
EMBEDDER = PracticeEmbedder()
INDEX = build_index("docs", EMBEDDER)
QUESTION = "How long is a password reset link valid?"


def spans_for(question, model):
    EXPORTER.clear()
    answer(question, INDEX, EMBEDDER, model)
    return {span.name: span for span in EXPORTER.get_finished_spans()}


def test_an_answer_has_one_span_per_step_under_one_parent():
    spans = spans_for(QUESTION, PracticeModel())
    assert set(spans) == {"answer", "retrieve", "model", "guard"}
    root = spans["answer"].context.span_id
    assert all(spans[name].parent.span_id == root for name in ("retrieve", "model", "guard"))


def test_spans_carry_status_tokens_and_scores():
    spans = spans_for(QUESTION, PracticeModel())
    assert spans["answer"].attributes["answer.status"] == "answered"
    assert spans["model"].attributes["model.tokens_out"] > 0
    assert spans["retrieve"].attributes["retrieve.top_score"] > 0.2


def test_no_span_contains_the_question_text():
    spans = spans_for(QUESTION, PracticeModel())
    values = [str(v) for span in spans.values() for v in span.attributes.values()]
    assert not any("password" in value or "reset" in value for value in values)


def test_a_model_without_a_name_is_still_traced():
    class Nameless:
        def ask(self, system, history, max_tokens=300):
            return {"text": "DONT_KNOW", "tokens_in": 1, "tokens_out": 1, "finish": "stop"}

    spans = spans_for(QUESTION, Nameless())
    assert spans["model"].attributes["model.name"] == "Nameless"
