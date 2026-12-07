"""A load test against the running service: many learners, the golden questions, latency and errors."""
import asyncio
import json
import sys
import time
from collections import Counter

import httpx2

TARGETS = {"p95_ms": 1500, "error_rate": 0.01}   # from SPEC.md's service targets


async def one(client, i, question, results):
    started = time.perf_counter()
    try:
        r = await client.post("/ask", json={"question": question}, headers={"X-Learner-Id": f"learner-{i % 200}"})
        status, cache = r.status_code, r.headers.get("X-Cache", "-")
    except httpx2.HTTPError as error:
        status, cache = type(error).__name__, "-"
    results.append(((time.perf_counter() - started) * 1000, status, cache))


async def run(base_url, total, concurrency):
    questions = [c["question"] for c in json.load(open("eval/golden.json", encoding="utf-8"))]
    results, gate = [], asyncio.Semaphore(concurrency)

    async def limited(i):
        async with gate:
            await one(client, i, questions[i % len(questions)], results)

    async with httpx2.AsyncClient(base_url=base_url, timeout=30) as client:
        started = time.perf_counter()
        await asyncio.gather(*(limited(i) for i in range(total)))
        seconds = time.perf_counter() - started
    return results, seconds


def summary(results, seconds):
    ms = sorted(r[0] for r in results)
    statuses = Counter(r[1] for r in results)
    errors = sum(n for status, n in statuses.items() if status != 200)
    pick = lambda share: ms[min(len(ms) - 1, int(share * len(ms)))]
    return {"requests": len(results), "per_second": round(len(results) / seconds, 1),
            "p50_ms": round(pick(0.50)), "p95_ms": round(pick(0.95)), "p99_ms": round(pick(0.99)),
            "statuses": dict(statuses), "cache": dict(Counter(r[2] for r in results)),
            "error_rate": round(errors / len(results), 3)}


if __name__ == "__main__":
    total, concurrency = int(sys.argv[1]), int(sys.argv[2])
    report = summary(*asyncio.run(run("http://127.0.0.1:8020", total, concurrency)))
    print(report)
    missed = [name for name, target in TARGETS.items() if report[name] > target]
    print("Below target: " + ", ".join(missed) if missed else "All service targets met")
    sys.exit(1 if missed else 0)
