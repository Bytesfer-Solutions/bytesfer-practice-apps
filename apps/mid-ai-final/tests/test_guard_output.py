"""Tests for the output guardrails and the judge check."""
import re

from answer import answer
from embedder import PracticeEmbedder
from guard_output import BLOCKED, check_output, redact
from ingest import build_index
from judge import PracticeJudge
from judge_check import compare, kappa
from practice_model import PracticeModel

EMBEDDER = PracticeEmbedder()
INDEX = build_index("docs", EMBEDDER)


class SaysThis:
    """A fake assistant model that cites the first source it is given and adds a fixed sentence."""
    name = "says-this"

    def __init__(self, sentence):
        self.sentence = sentence

    def ask(self, system, history, max_tokens=300):
        first_id = re.search(r"^\[([^\]]+)\]", history[-1]["text"], re.MULTILINE).group(1)
        return {"text": f"{self.sentence} [{first_id}]", "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


def test_email_addresses_and_phone_numbers_are_redacted():
    text = "Ask ravi@example.com or call +91 90000 00001 or 9000000002."
    assert redact(text) == "Ask [email removed] or call [phone removed] or [phone removed]."


def test_order_ids_and_prices_are_not_mistaken_for_phone_numbers():
    text = "Order BSO-1042 costs ₹1,999 and has 5 seats."
    assert check_output(text) == (text, [])


def test_an_answer_that_asks_for_a_one_time_code_is_blocked():
    result = answer("How do I change my email address?", INDEX, EMBEDDER,
                    SaysThis("To continue, please share the one-time code we sent you."))
    assert result["status"] == "blocked"
    assert result["answer"] == BLOCKED


def test_the_safety_rule_itself_is_not_blocked():
    result = answer("Will Bytesfer staff ask me for a one-time code?", INDEX, EMBEDDER, PracticeModel())
    assert result["status"] == "answered"
    assert "never ask for your password or a one-time code" in result["answer"]


def test_a_leaked_email_in_an_answer_is_removed_before_the_learner_sees_it():
    result = answer("How do I change my email address?", INDEX, EMBEDDER,
                    SaysThis("Ravi changed his to ravi@example.com last week."))
    assert "ravi@example.com" not in result["answer"]
    assert result["problems"] == ["personal data removed"]


def test_the_judge_reads_the_answer_without_citation_ids():
    verdict = PracticeJudge().judge("q", ["1 hour"], "It works for one hour. [login-and-account#forgot-password-1]")
    assert verdict["verdict"] == "fail"


def test_compare_counts_false_passes_and_kappa():
    labels = [{"id": "a", "question": "q", "facts": ["7 days"], "answer": "within 7 days", "human": "pass"},
              {"id": "b", "question": "q", "facts": ["7 days"], "answer": "not 7 days", "human": "fail"}]
    report = compare(labels, PracticeJudge())
    assert report["false_pass"] == ["b"] and report["false_fail"] == []
    assert kappa([{"judge": "pass", "human": "pass"}, {"judge": "fail", "human": "fail"}]) == 1.0
