"""A stronger practice model: it also knows a few words learners use that the documents say differently.
Not AI. It stands in for a bigger, slower, more expensive model, and is priced like one."""
import re

from embedder import words
from practice_model import PracticeModel

SYNONYMS = {"click": {"choose", "open"}, "money": {"refund"}, "card": {"payment", "method"},
            "method": {"pay"}, "valid": {"work"}, "install": {"app"}, "study": {"course"}}


class StrongPracticeModel(PracticeModel):
    name = "practice-strong"

    def ask(self, system, history, max_tokens=300):
        prompt = history[-1]["text"]
        question = set(words(prompt.split("Question:")[-1]))
        question |= {extra for word in question for extra in SYNONYMS.get(word, set())}
        best = (0, None, None)
        for source_id, body in re.findall(r"^\[([^\]]+)\] \(updated [^)]*\)\n(.+)$", prompt, re.MULTILINE):
            for sentence in re.split(r"(?<=\.) ", body):
                overlap = len(question & set(words(sentence)))
                if overlap > best[0]:
                    best = (overlap, sentence, source_id)
        text = "DONT_KNOW" if best[0] < 2 else f"{best[1]} [{best[2]}]"
        return {"text": text, "tokens_in": len(prompt.split()), "tokens_out": len(text.split()), "finish": "stop"}
