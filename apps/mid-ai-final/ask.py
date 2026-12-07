"""Ask the help-desk assistant from the terminal: python ask.py "your question" """
import os
import sys

from answer import answer
from embedder import PracticeEmbedder
from ingest import build_index


def make_model():
    if os.environ.get("HELPDESK_MODEL") == "llm":
        from llm_model import LLMModel   # the real model, on your computer only
        return LLMModel()
    from practice_model import PracticeModel
    return PracticeModel()


if __name__ == "__main__":
    question = " ".join(sys.argv[1:])
    embedder = PracticeEmbedder()
    result = answer(question, build_index("docs", embedder), embedder, make_model())
    print(result["answer"])
    print("Sources:", ", ".join(result["citations"]) or "none", f"({result['status']})")
