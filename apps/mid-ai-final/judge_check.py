"""How far can we trust a judge? Compare its verdicts with human labels on eval/judge_labels.json."""
import json
import os
import sys

from judge import LLMJudge, PracticeJudge


def compare(labels, judge):
    rows = []
    for item in labels:
        verdict = judge.judge(item["question"], item["facts"], item["answer"])["verdict"]
        rows.append({"id": item["id"], "human": item["human"], "judge": verdict})
    agree = [r for r in rows if r["judge"] == r["human"]]
    false_pass = [r["id"] for r in rows if r["judge"] == "pass" and r["human"] == "fail"]
    false_fail = [r["id"] for r in rows if r["judge"] != "pass" and r["human"] == "pass"]
    return {"rows": rows, "agreement": len(agree) / len(rows), "false_pass": false_pass,
            "false_fail": false_fail, "kappa": kappa(rows)}


def kappa(rows):
    """Cohen's kappa: agreement corrected for the agreement two coin-flippers would reach by chance."""
    n = len(rows)
    observed = sum(r["judge"] == r["human"] for r in rows) / n
    p_judge = sum(r["judge"] == "pass" for r in rows) / n
    p_human = sum(r["human"] == "pass" for r in rows) / n
    chance = p_judge * p_human + (1 - p_judge) * (1 - p_human)
    return (observed - chance) / (1 - chance) if chance < 1 else 1.0


def stuffing_probe(labels, judge):
    """Bias probe: add the facts' words to answers humans failed. A fair judge must not change its verdict."""
    flipped = []
    for item in labels:
        if item["human"] == "fail" and judge.judge(item["question"], item["facts"], item["answer"])["verdict"] != "pass":
            stuffed = item["answer"] + " Keywords: " + " ".join(item["facts"]) + "."
            if judge.judge(item["question"], item["facts"], stuffed)["verdict"] == "pass":
                flipped.append(item["id"])
    return flipped


if __name__ == "__main__":
    labels = json.load(open("eval/judge_labels.json", encoding="utf-8"))
    if os.environ.get("HELPDESK_JUDGE") == "llm":
        from llm_model import LLMModel   # your llm_client, on your computer only
        judge = LLMJudge(LLMModel())
    else:
        judge = PracticeJudge()
    report = compare(labels, judge)
    print(f"judge: {judge.name}  labels: {len(labels)}  agreement: {report['agreement']:.2f}  kappa: {report['kappa']:.2f}")
    print("false passes (judge pass, human fail): " + (", ".join(report["false_pass"]) or "none"))
    print("false fails  (judge fail, human pass): " + (", ".join(report["false_fail"]) or "none"))
    print("stuffing probe, fails turned into passes: " + (", ".join(stuffing_probe(labels, judge)) or "none"))
    sys.exit(1 if report["false_pass"] else 0)
