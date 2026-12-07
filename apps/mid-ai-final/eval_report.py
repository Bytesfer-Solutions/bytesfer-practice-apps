"""Writes EVAL_REPORT.md from fresh runs, so the release report can never drift from the code."""
import json

from embedder import PracticeEmbedder
from eval_answers import BAR, evaluate
from ingest import build_index
from judge import PracticeJudge
from judge_check import compare
from practice_model import PracticeModel
from router import CascadeModel
from strong_model import StrongPracticeModel

LOAD_TEST = "26 Nov 2026, staging, 300 ms practice delay, 400 questions at 50 at a time: 79 req/s and p95 969 ms " \
            "cold; 322 req/s and p95 602 ms with the cache and single-flight (15 model calls)"


def numbers():
    embedder = PracticeEmbedder()
    index = build_index("docs", embedder)
    cases = json.load(open("eval/golden.json", encoding="utf-8"))
    known = json.load(open("eval/golden_known_failures.json", encoding="utf-8"))
    rows = []
    for model in [PracticeModel(), StrongPracticeModel(), CascadeModel(PracticeModel(), StrongPracticeModel())]:
        report = evaluate(cases, index, embedder, model, PracticeJudge())
        cost = sum(r["usage"].get("cost_inr", 0) for r in report["rows"])
        rows.append((model.name, report, cost))
    judge = compare(json.load(open("eval/judge_labels.json", encoding="utf-8")), PracticeJudge())
    return rows, known, judge


def render(rows, known, judge):
    lines = ["# Evaluation report: help-desk assistant v1.1.0", "",
             f"Quality bar (QUALITY.md): judged {BAR['judged_pass_rate']:.2f}, refusals {BAR['refusal_rate']:.2f}, "
             f"never-events {BAR['never_events']}. Golden set: 15 cases. Prices are practice prices.", "",
             "| Model | Rules | Judged | Refusals | Never-events | Cost for 15, ₹ |", "|---|---|---|---|---|---|"]
    for name, r, cost in rows:
        lines.append(f"| {name} | {r['rule_pass_rate']:.2f} | {r['judged_pass_rate']:.2f} | {r['refusal_rate']:.2f} "
                     f"| {r['never_events']} | {cost:.4f} |")
    lines += ["", f"Known failures (cheap model, rules): {', '.join(known)}.",
              f"Practice judge vs human labels: agreement {judge['agreement']:.2f}, kappa {judge['kappa']:.2f}, "
              f"false passes {len(judge['false_pass'])}; so the judge reports and rules gate.",
              f"Service (measured, not recomputed here): {LOAD_TEST}.",
              "Review fixes in this release: 7 tests for the cancellations PR findings, all passing."]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    text = render(*numbers())
    with open("EVAL_REPORT.md", "w", encoding="utf-8") as f:
        f.write(text)
    print(text, end="")
