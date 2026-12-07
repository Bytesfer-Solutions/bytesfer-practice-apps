"""Judges for answer quality, with one interface: judge(question, facts, answer) -> {"verdict", "reason"}."""
import json
import re

from embedder import words

JUDGE_SYSTEM = """You grade one help-desk answer against reference facts.
Pass only if the answer states every reference fact. Use no other knowledge.
Reply with JSON only: {"verdict": "pass" or "fail", "reason": "<one short sentence>"}"""


def without_citations(answer):
    """The answer as the learner reads it: citation ids such as [refunds#who-can-get-a-refund-1] removed."""
    return re.sub(r"\s*\[[a-z0-9-]+#[a-z0-9-]+\]", "", answer).strip()


def judge_prompt(question, facts, answer):
    return f"Question: {question}\nReference facts: {'; '.join(facts)}\nAnswer: {without_citations(answer)}"


class PracticeJudge:
    """Not AI: a fact counts as stated when all its words appear in the answer, in any order."""

    name = "practice-judge"

    def judge(self, question, facts, answer):
        said = set(words(without_citations(answer)))
        missing = [fact for fact in facts if not set(words(fact)) <= said]
        if missing:
            return {"verdict": "fail", "reason": "missing: " + "; ".join(missing)}
        return {"verdict": "pass", "reason": "states every reference fact"}


class LLMJudge:
    """A model with ask(system, history) as the judge: the practice model's interface, or your llm_client."""

    def __init__(self, model):
        self.model = model
        self.name = "llm-judge:" + model.name

    def judge(self, question, facts, answer):
        reply = self.model.ask(JUDGE_SYSTEM, [{"role": "user", "text": judge_prompt(question, facts, answer)}],
                               max_tokens=100)
        try:
            data = json.loads(reply["text"])
            verdict = data["verdict"]
        except (ValueError, KeyError, TypeError):
            return {"verdict": "error", "reason": "unreadable judge reply: " + reply["text"][:60]}
        if verdict not in ("pass", "fail"):
            return {"verdict": "error", "reason": f"unknown verdict {verdict!r}"}
        return {"verdict": verdict, "reason": str(data.get("reason", ""))}
