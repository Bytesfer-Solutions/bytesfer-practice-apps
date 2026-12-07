"""Tests for the cascade: cheap first, strong only when needed, and the real cost."""
import json

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from limits import cost_inr
from practice_model import PracticeModel
from router import CascadeModel
from strong_model import StrongPracticeModel


class Spy:
    """A fake model that always gives the same reply and counts its calls."""

    def __init__(self, name, text):
        self.name, self.text, self.calls = name, text, 0

    def ask(self, system, history, max_tokens=300):
        self.calls += 1
        return {"text": self.text, "tokens_in": 100, "tokens_out": 10, "finish": "stop"}


HISTORY = [{"role": "user", "text": "Sources: ...\n\nQuestion: q"}]


def test_a_good_cheap_answer_never_calls_the_strong_model():
    cheap, strong = Spy("practice-model", "It works for 1 hour. [a#b]"), Spy("practice-strong", "x")
    reply = CascadeModel(cheap, strong).ask("s", HISTORY)
    assert (cheap.calls, strong.calls, reply["route"]) == (1, 0, "practice-model")
    assert reply["cost_inr"] == cost_inr("practice-model", 100, 10)


def test_dont_know_or_no_citation_escalates_and_costs_both_calls():
    for cheap_text in ["DONT_KNOW", "It works for 1 hour."]:
        strong = Spy("practice-strong", "It works for 1 hour. [a#b]")
        reply = CascadeModel(Spy("practice-model", cheap_text), strong).ask("s", HISTORY)
        assert strong.calls == 1 and reply["route"] == "practice-strong"
        assert (reply["tokens_in"], reply["tokens_out"]) == (200, 20)
        assert reply["cost_inr"] == cost_inr("practice-model", 100, 10) + cost_inr("practice-strong", 100, 10)


def test_on_the_golden_set_the_cascade_matches_the_strong_model_for_less():
    embedder = PracticeEmbedder()
    index = build_index("docs", embedder)
    cases = json.load(open("eval/golden.json", encoding="utf-8"))

    def run(model):
        report = evaluate(cases, index, embedder, model, PracticeJudge())
        return report["rule_pass_rate"], sum(r["usage"].get("cost_inr", 0) for r in report["rows"])

    strong_rate, strong_cost = run(StrongPracticeModel())
    cascade_rate, cascade_cost = run(CascadeModel(PracticeModel(), StrongPracticeModel()))
    assert cascade_rate == strong_rate and cascade_cost < strong_cost / 2
