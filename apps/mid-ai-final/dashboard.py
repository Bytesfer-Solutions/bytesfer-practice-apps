"""A quality and cost dashboard from one golden-set run: traces in memory, a summary, dashboard.html."""
import html
import json
from collections import Counter

from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from practice_model import PracticeModel
from tracing import setup_tracing

PRICE_PER_1K = {"in": 0.10, "out": 0.40}   # practice prices in rupees, made up for this course


def percentile(values, share):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(share * len(ordered)))]


def summarise(spans, report):
    steps = {}
    for span in spans:
        steps.setdefault(span.name, []).append((span.end_time - span.start_time) / 1e6)
    models = [s.attributes for s in spans if s.name == "model"]
    tokens_in = sum(a.get("model.tokens_in", 0) for a in models)
    tokens_out = sum(a.get("model.tokens_out", 0) for a in models)
    return {
        "quality": {name: round(report[name], 2) for name in ("rule_pass_rate", "judged_pass_rate", "refusal_rate", "never_events")},
        "outcomes": dict(Counter(s.attributes["answer.status"] for s in spans if s.name == "answer")),
        "latency_ms": {name: {"count": len(ms), "p50": round(percentile(ms, 0.5), 2), "p95": round(percentile(ms, 0.95), 2)}
                       for name, ms in steps.items()},
        "tokens": {"in": tokens_in, "out": tokens_out},
        "cost_inr": round(tokens_in / 1000 * PRICE_PER_1K["in"] + tokens_out / 1000 * PRICE_PER_1K["out"], 4),
    }


def write_html(summary, path="dashboard.html"):
    rows = "".join(f"<tr><th>{html.escape(section)}</th><td><pre>{html.escape(json.dumps(values, indent=1))}</pre></td></tr>"
                   for section, values in summary.items())
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"<!doctype html><meta charset='utf-8'><title>Help-desk dashboard</title>"
                f"<h1>Help-desk quality and cost</h1><table border='1'>{rows}</table>")


if __name__ == "__main__":
    exporter = InMemorySpanExporter()
    setup_tracing(exporter)
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/golden.json", encoding="utf-8"))
    report = evaluate(cases, build_index("docs", embedder), embedder, PracticeModel(), PracticeJudge())
    summary = summarise(exporter.get_finished_spans(), report)
    write_html(summary)
    for section, values in summary.items():
        print(f"{section}: {values}")
    print("Wrote dashboard.html")
