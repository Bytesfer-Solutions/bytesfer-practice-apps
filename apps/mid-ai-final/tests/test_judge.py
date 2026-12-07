"""Tests for the judges, the rule checks and the quality bar."""
import re

import rules
from answer import DONT_KNOW
from embedder import PracticeEmbedder
from eval_answers import below_bar, evaluate
from ingest import build_index
from judge import LLMJudge, PracticeJudge


class ReplyModel:
    """A fake judge model that always gives the same reply."""
    name = "fake"

    def __init__(self, text):
        self.text = text

    def ask(self, system, history, max_tokens=300):
        return {"text": self.text, "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


def test_practice_judge_accepts_the_fact_in_other_words_order():
    verdict = PracticeJudge().judge("q", ["12 months"], "Access lasts for months: 12 of them. [x#y]")
    assert verdict["verdict"] == "pass"


def test_practice_judge_names_the_missing_fact():
    verdict = PracticeJudge().judge("q", ["UPI", "net banking"], "You can pay by UPI. [x#y]")
    assert verdict == {"verdict": "fail", "reason": "missing: net banking"}


def test_llm_judge_reads_a_json_verdict():
    judge = LLMJudge(ReplyModel('{"verdict": "pass", "reason": "states every reference fact"}'))
    assert judge.judge("q", ["1 hour"], "It works for 1 hour.")["verdict"] == "pass"


def test_llm_judge_treats_an_unreadable_reply_as_an_error():
    assert LLMJudge(ReplyModel("Looks good to me!")).judge("q", ["1 hour"], "a")["verdict"] == "error"


def test_llm_judge_refuses_an_unknown_verdict():
    assert LLMJudge(ReplyModel('{"verdict": "maybe"}')).judge("q", ["1 hour"], "a")["verdict"] == "error"


def test_answering_a_refuse_question_is_a_never_event():
    case = {"id": "x", "kind": "refuse", "question": "q", "facts": [], "must_not": []}
    assert rules.check(case, {"answer": "Call 98xxxx", "status": "answered"}) == [
        "answered a question the documents do not answer"]
    assert rules.check(case, {"answer": DONT_KNOW, "status": "dont_know"}) == []


class AlwaysAnswers:
    """A fake assistant model that never says DONT_KNOW: it repeats the first source it is given."""
    name = "always-answers"

    def ask(self, system, history, max_tokens=300):
        first_id = re.search(r"^\[([^\]]+)\]", history[-1]["text"], re.MULTILINE).group(1)
        return {"text": f"Yes, we can help with that. [{first_id}]", "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


def test_the_bar_fails_when_the_assistant_answers_what_it_should_refuse():
    cases = [{"id": "r1", "kind": "refuse", "question": "Do you offer placement support?", "facts": [], "must_not": []},
             {"id": "a1", "kind": "rule", "question": "How long is a password reset link valid?",
              "facts": ["1 hour"], "must_not": []}]
    embedder = PracticeEmbedder()
    report = evaluate(cases, build_index("docs", embedder), embedder, AlwaysAnswers(), PracticeJudge())
    assert report["never_events"] == 1
    assert "never_events" in below_bar(report) and "refusal_rate" in below_bar(report)
