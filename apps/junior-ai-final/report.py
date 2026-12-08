"""Retrieval report (recall@k, MRR) and answer checks on the labelled question set."""
import json
import sys

from answer import DONT_KNOW, answer
from embedder import PracticeEmbedder
from ingest import build_index
from practice_model import PracticeModel
from retrieve import search

K = 3
TARGETS = {"recall_at_k": 0.9, "refusal_rate": 1.0}   # from SPEC.md


def first_relevant_rank(ranked_ids, relevant):
    """1 for the first position, 2 for the second, ...; None if no relevant id is in the list."""
    for position, chunk_id in enumerate(ranked_ids, start=1):
        if chunk_id in relevant:
            return position
    return None


def recall_at_k(ranks, k):
    return sum(1 for r in ranks if r is not None and r <= k) / len(ranks)


def mean_reciprocal_rank(ranks):
    return sum(1 / r for r in ranks if r is not None) / len(ranks)


def answer_passes(case, result):
    if case.get("dont_know"):
        return result["answer"] == DONT_KNOW
    return (result["status"] == "answered"
            and any(c in case["relevant"] for c in result["citations"])
            and case["must_contain"] in result["answer"])


def run(cases, index, embedder, model):
    ranks, rows = [], []
    for case in cases:
        ok = answer_passes(case, answer(case["question"], index, embedder, model, k=K))
        rank, stage = None, ""
        if case["relevant"]:
            ranked = [c["id"] for c in search(index, case["question"], embedder, k=10, min_score=0)]
            rank = first_relevant_rank(ranked, case["relevant"])
            ranks.append(rank)
            if not ok:
                stage = "retrieval" if rank is None or rank > K else "answer"
        rows.append({"question": case["question"], "rank": rank, "ok": ok, "stage": stage,
                     "dont_know": case.get("dont_know", False)})
    refusals = [row["ok"] for row in rows if row["dont_know"]]
    answerable = [row["ok"] for row in rows if not row["dont_know"]]
    return {"recall_at_k": recall_at_k(ranks, K), "mrr": mean_reciprocal_rank(ranks),
            "answer_pass_rate": sum(answerable) / len(answerable),
            "refusal_rate": sum(refusals) / len(refusals), "rows": rows}


if __name__ == "__main__":
    embedder = PracticeEmbedder()
    cases = json.load(open("eval/questions.json", encoding="utf-8"))
    report = run(cases, build_index("docs", embedder), embedder, PracticeModel())
    for row in report["rows"]:
        print(f"{'PASS' if row['ok'] else 'FAIL'}  rank {row['rank'] or '-'}  {row['question']}"
              + (f"  <- {row['stage']} stage" if row["stage"] else ""))
    print(f"recall@{K}: {report['recall_at_k']:.2f}  MRR: {report['mrr']:.2f}  "
          f"answers: {report['answer_pass_rate']:.2f}  refusals: {report['refusal_rate']:.2f}")
    missed = [name for name, target in TARGETS.items() if report[name] < target]
    print("Below target: " + ", ".join(missed) if missed else "All targets met")
    sys.exit(1 if missed else 0)
