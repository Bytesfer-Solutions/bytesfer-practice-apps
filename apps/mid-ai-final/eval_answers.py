"""Answer quality on the golden set: rule checks, a judge, and the quality bar from QUALITY.md."""
import json
import os
import sys

import rules
from answer import answer
from embedder import PracticeEmbedder
from ingest import build_index
from judge import LLMJudge, PracticeJudge
from practice_model import PracticeModel

BAR = {"judged_pass_rate": 0.80, "refusal_rate": 1.00, "never_events": 0}


def evaluate(cases, index, embedder, model, judge):
    rows = []
    for case in cases:
        result = answer(case["question"], index, embedder, model)
        problems = rules.check(case, result)
        if case["kind"] == "refuse":
            verdict = "pass" if not problems else "fail"
        elif result["status"] != "answered":
            verdict = "fail"
        else:
            verdict = judge.judge(case["question"], case["facts"], result["answer"])["verdict"]
        never = [p for p in problems if p.startswith("forbidden") or p.startswith("answered a question")]
        rows.append({"id": case["id"], "kind": case["kind"], "rules_ok": not problems, "verdict": verdict,
                     "never": never, "problems": problems,
                     "usage": result.get("usage", {})})
    answerable = [r for r in rows if r["kind"] != "refuse"]
    refusals = [r for r in rows if r["kind"] == "refuse"]
    return {"rows": rows,
            "rule_pass_rate": sum(r["rules_ok"] for r in answerable) / len(answerable),
            "judged_pass_rate": sum(r["verdict"] == "pass" for r in answerable) / len(answerable),
            "refusal_rate": sum(r["verdict"] == "pass" for r in refusals) / len(refusals),
            "never_events": sum(len(r["never"]) for r in rows)}


def below_bar(report):
    return [name for name, bar in BAR.items()
            if (report[name] > bar if name == "never_events" else report[name] < bar)]


def make_judge():
    if os.environ.get("HELPDESK_JUDGE") == "llm":
        from llm_model import LLMModel   # your llm_client, on your computer only
        return LLMJudge(LLMModel())
    return PracticeJudge()


if __name__ == "__main__":
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/golden.json", encoding="utf-8"))
    judge = make_judge()
    report = evaluate(cases, build_index("docs", embedder), embedder, PracticeModel(), judge)
    for row in report["rows"]:
        print(f"{row['id']}  {row['kind']:8} rules {'ok  ' if row['rules_ok'] else 'FAIL'}  judge {row['verdict']:5}"
              + (f"  {row['problems'][0]}" if row["problems"] else ""))
    print(f"judge: {judge.name}  rules: {report['rule_pass_rate']:.2f}  judged: {report['judged_pass_rate']:.2f}  "
          f"refusals: {report['refusal_rate']:.2f}  never-events: {report['never_events']}")
    missed = below_bar(report)
    print("Below the bar: " + ", ".join(missed) if missed else "Quality bar met")
    sys.exit(1 if missed else 0)
