"""Find the chunks that best match a question."""
import re

from embedder import cosine

MIN_SCORE = 0.2
CODE_BOOST = 0.3

# Words learners use that the documents say differently: added to the question before searching.
EXPANSIONS = {
    "welcome10": "coupon",
    "flat200": "coupon",
    "money back": "refund",
    "reimbursement": "refund",
}


def expand_query(question):
    extra = [word for phrase, word in EXPANSIONS.items() if phrase in question.lower()]
    return " ".join([question] + extra)


def search(index, question, embedder, k=3, min_score=MIN_SCORE):
    query = embedder.embed(expand_query(question))
    codes = re.findall(r"\b[A-Z]+[0-9]+\b", question)     # exact codes such as WELCOME10
    scored = []
    for chunk in index["chunks"]:
        score = cosine(query, chunk["vector"])
        if any(code in chunk["text"] for code in codes):
            score += CODE_BOOST
        scored.append((score, chunk))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [dict(chunk, score=round(score, 3)) for score, chunk in scored[:k] if score >= min_score]
