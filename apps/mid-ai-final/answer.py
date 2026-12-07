"""Grounded answers with citations, from any model with ask(system, history)."""
import re

from guard_output import check_output
from limits import cost_inr
from retrieve import search
from tracing import tracer

DONT_KNOW = "I could not find this in the help-desk documents. Please write to the help desk."
FAILED = "Sorry, I cannot answer right now. Please try again in a few minutes."

SYSTEM = """You are the Bytesfer Solutions help-desk assistant.
Answer only from the sources in the message. After each sentence, cite its source id in
square brackets, for example [refunds#who-can-get-a-refund-1].
If the sources do not answer the question, reply exactly: DONT_KNOW
Never use other knowledge. Never guess prices, dates or limits."""


def build_prompt(question, chunks):
    sources = "\n\n".join(f"[{c['id']}] (updated {c['updated']})\n{c['text']}" for c in chunks)
    return f"Sources:\n{sources}\n\nQuestion: {question}"


def cited_ids(text, allowed_ids):
    """The ids the reply cites, or None if it cites nothing or an id it was not given."""
    cited = re.findall(r"\[([a-z0-9-]+#[a-z0-9-]+)\]", text)
    if not cited or any(c not in allowed_ids for c in cited):
        return None
    return list(dict.fromkeys(cited))


def answer(question, index, embedder, model, k=3):
    with tracer.start_as_current_span("answer") as span:
        span.set_attribute("question.chars", len(question))
        result = _answer(question, index, embedder, model, k)
        span.set_attribute("answer.status", result["status"])
        return result


def _answer(question, index, embedder, model, k):
    with tracer.start_as_current_span("retrieve") as span:
        chunks = search(index, question, embedder, k=k)
        span.set_attribute("retrieve.chunks", len(chunks))
        if chunks:
            span.set_attribute("retrieve.top_score", round(chunks[0]["score"], 3))
    if not chunks:
        return {"answer": DONT_KNOW, "citations": [], "status": "no_sources"}
    with tracer.start_as_current_span("model") as span:
        span.set_attribute("model.name", getattr(model, "name", type(model).__name__))
        try:
            reply = model.ask(SYSTEM, [{"role": "user", "text": build_prompt(question, chunks)}])
        except (TimeoutError, ConnectionError) as error:
            span.set_attribute("model.error", type(error).__name__)
            return {"answer": FAILED, "citations": [], "status": "model_error"}
        span.set_attribute("model.tokens_in", reply["tokens_in"])
        span.set_attribute("model.tokens_out", reply["tokens_out"])
        span.set_attribute("model.finish", reply["finish"])
        name = getattr(model, "name", type(model).__name__)
        usage = {"in": reply["tokens_in"], "out": reply["tokens_out"],
                 "cost_inr": reply.get("cost_inr", cost_inr(name, reply["tokens_in"], reply["tokens_out"]))}
    text = reply["text"].strip()
    if text == "DONT_KNOW":
        return {"answer": DONT_KNOW, "citations": [], "status": "dont_know", "usage": usage}
    citations = cited_ids(text, {c["id"] for c in chunks})
    if citations is None:
        return {"answer": DONT_KNOW, "citations": [], "status": "rejected", "usage": usage}
    with tracer.start_as_current_span("guard") as span:
        safe, problems = check_output(text)
        span.set_attribute("guard.problems", len(problems))
    if "asks the learner for a secret" in problems:
        return {"answer": safe, "citations": [], "status": "blocked", "problems": problems, "usage": usage}
    return {"answer": safe, "citations": citations, "status": "answered", "problems": problems, "usage": usage}
