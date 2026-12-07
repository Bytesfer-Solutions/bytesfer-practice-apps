"""Answer two questions with tracing on, printing one line per finished span."""
from opentelemetry.sdk.trace.export import ConsoleSpanExporter

from answer import answer
from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel
from tracing import setup_tracing


def one_line(span):
    ms = (span.end_time - span.start_time) / 1e6
    parent = "  " if span.parent else ""
    attrs = " ".join(f"{key}={value}" for key, value in span.attributes.items())
    return f"{parent}{span.name:8} {ms:6.2f} ms  {attrs}\n"


setup_tracing(ConsoleSpanExporter(formatter=one_line))
embedder = PracticeEmbedder()
index = build_index("docs", embedder)
for question in ["How long is a password reset link valid?", "Do you offer placement support?"]:
    print(f"Q: {question}")
    answer(question, index, embedder, PracticeModel())
