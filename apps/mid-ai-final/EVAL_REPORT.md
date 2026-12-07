# Evaluation report: help-desk assistant v1.1.0

Quality bar (QUALITY.md): judged 0.80, refusals 1.00, never-events 0. Golden set: 15 cases. Prices are practice prices.

| Model | Rules | Judged | Refusals | Never-events | Cost for 15, ₹ |
|---|---|---|---|---|---|
| practice-model | 0.69 | 0.77 | 1.00 | 0 | 0.1752 |
| practice-strong | 0.85 | 0.92 | 1.00 | 0 | 0.9620 |
| cascade | 0.85 | 0.92 | 1.00 | 0 | 0.4302 |

Known failures (cheap model, rules): g01, g02, g03, g11.
Practice judge vs human labels: agreement 0.50, kappa 0.00, false passes 5; so the judge reports and rules gate.
Service (measured, not recomputed here): 26 Nov 2026, staging, 300 ms practice delay, 400 questions at 50 at a time: 79 req/s and p95 969 ms cold; 322 req/s and p95 602 ms with the cache and single-flight (15 model calls).
Review fixes in this release: 7 tests for the cancellations PR findings, all passing.
