"""A practice model for development and tests. Not AI: it copies the best-matching source sentence."""
import re

from embedder import words


class PracticeModel:
    name = "practice-model"

    def ask(self, system, history, max_tokens=300):
        prompt = history[-1]["text"]
        question = set(words(prompt.split("Question:")[-1]))
        best = (0, None, None)
        for source_id, body in re.findall(r"^\[([^\]]+)\] \(updated [^)]*\)\n(.+)$", prompt, re.MULTILINE):
            for sentence in re.split(r"(?<=\.) ", body):
                overlap = len(question & set(words(sentence)))
                if overlap > best[0]:
                    best = (overlap, sentence, source_id)
        text = "DONT_KNOW" if best[0] < 2 else f"{best[1]} [{best[2]}]"
        return {"text": text, "tokens_in": len(prompt.split()), "tokens_out": len(text.split()), "finish": "stop"}
