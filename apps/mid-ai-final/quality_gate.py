"""The answer-quality gate for CI: exact rules, refusals and never-events decide; the judge only reports."""
import json
import sys

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from practice_model import PracticeModel


def check(report, known_failures):
    """(problems, now_passing). Any problem fails the gate."""
    problems = []
    if report["never_events"]:
        problems.append(f"{report['never_events']} never-event(s)")
    if report["refusal_rate"] < 1.0:
        problems.append(f"refusal rate {report['refusal_rate']:.2f} is below 1.00")
    failing = {row["id"] for row in report["rows"] if not row["rules_ok"]}
    problems += [f"new rule failure: {case_id}" for case_id in sorted(failing - set(known_failures))]
    now_passing = sorted(set(known_failures) - failing)
    return problems, now_passing


if __name__ == "__main__":
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/golden.json", encoding="utf-8"))
    known = json.load(open("eval/golden_known_failures.json", encoding="utf-8"))
    report = evaluate(cases, build_index("docs", embedder), embedder, PracticeModel(), PracticeJudge())
    problems, now_passing = check(report, known)
    print(f"rules {report['rule_pass_rate']:.2f}  refusals {report['refusal_rate']:.2f}  "
          f"never-events {report['never_events']}  known failures {len(known)}  "
          f"(judge, reported only: {report['judged_pass_rate']:.2f})")
    for case_id in now_passing:
        print(f"now passing (remove from golden_known_failures.json): {case_id}")
    print("\n".join("FAILED: " + p for p in problems) if problems else "Quality gate passed")
    sys.exit(1 if problems else 0)
