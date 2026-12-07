"""The release gate: spec targets met, and no answer failure that is not already known."""
import json
import sys

from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel
from report import TARGETS, run


def check(report, known_failures):
    problems = [f"{name} {report[name]:.2f} is below {target}"
                for name, target in TARGETS.items() if report[name] < target]
    failing = {row["question"] for row in report["rows"] if not row["ok"]}
    problems += [f"new failure: {q}" for q in sorted(failing - set(known_failures))]
    fixed = sorted(set(known_failures) - failing)
    return problems, fixed


if __name__ == "__main__":
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/questions.json", encoding="utf-8"))
    known = json.load(open("eval/known_failures.json", encoding="utf-8"))
    report = run(cases, build_index("docs", embedder), embedder, PracticeModel())
    print(f"recall@3 {report['recall_at_k']:.2f}  MRR {report['mrr']:.2f}  "
          f"answers {report['answer_pass_rate']:.2f}  refusals {report['refusal_rate']:.2f}  "
          f"known failures {len(known)}")
    problems, fixed = check(report, known)
    for question in fixed:
        print(f"now passing (remove from known_failures.json): {question}")
    for problem in problems:
        print(f"GATE FAILED: {problem}")
    print("Gate passed" if not problems else "Gate failed")
    sys.exit(1 if problems else 0)
