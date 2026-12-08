"""Grounded answers with citations, from any model with ask(system, history)."""
import re

from retrieve import search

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
    chunks = search(index, question, embedder, k=k)
    if not chunks:
        return {"answer": DONT_KNOW, "citations": [], "status": "no_sources"}
    try:
        reply = model.ask(SYSTEM, [{"role": "user", "text": build_prompt(question, chunks)}])
    except (TimeoutError, ConnectionError):
        return {"answer": FAILED, "citations": [], "status": "model_error"}
    text = reply["text"].strip()
    if text == "DONT_KNOW":
        return {"answer": DONT_KNOW, "citations": [], "status": "dont_know"}
    citations = cited_ids(text, {c["id"] for c in chunks})
    if citations is None:
        return {"answer": DONT_KNOW, "citations": [], "status": "rejected"}
    return {"answer": text, "citations": citations, "status": "answered"}
