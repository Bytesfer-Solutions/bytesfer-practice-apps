# Runbook: Bytesfer help-desk assistant

Start here when an alert fires or a learner reports a problem. Every check uses the service's own
signals: status codes, the X-Cache header, GET /usage, the request log and the traces.

| Symptom | Check | Likely cause | Action |
|---|---|---|---|
| Many 429 rate_limited | Request log: one learner id or address many times a minute | A script, or a real burst (exam week) | One learner: leave the limit, contact them. Many: raise HELPDESK_RATE_LIMIT for the day and restart |
| 429 daily_limit for one learner | GET /usage with their X-Learner-Id | They used today's tokens | Expected; it resets tomorrow. Support can explain; do not raise it for one person without a reason |
| 503 budget for everyone | Dashboard: spend today vs HELPDESK_SERVICE_INR | Traffic or cost per answer is higher than planned | Check the escalation rate first (routing); if real demand, raise the budget with the owner's approval |
| 503 model_unavailable or 504 timeout | Traces: model spans with model.error; provider status page | The model provider is down or slow | Set HELPDESK_ROUTING=cheap if only the strong model is affected and restart; tell learners if both are |
| Answers slow, p95 above target | Traces: which span is slow; load test | Model latency, too few workers (HELPDESK_WORKERS), cache off | Model: route more to the cheap model. Workers: raise them. Cache: check HELPDESK_CACHE_TTL_S |
| Quality gate fails in CI | quality_gate.py output: which case is new | A change in retrieval, prompt, routing or documents | Do not merge. Compare the case before and after; fix or, with a reason, update golden_known_failures.json |
| Learners get an old rule after a document change | X-Cache: hit on the old answer; docs_version in the code | A cache key without the documents' version | The key includes docs_version; if a shared cache is used, check every instance runs the new version |
| Cost per answer jumped | Route report on the golden set; escalation count | More questions escalate to the strong model | Find which questions escalate; fix retrieval or wording before paying for the strong model |
| A learner says an order was cancelled that they did not cancel | Request log and traces for cancel_order steps; the order's status history | A bug in cancel_order, or someone with the learner's login | Restore the status with finance; check tests in tests/test_review_findings.py still pass; never re-add an email argument |
| A review on a course page is offensive, false or contains an instruction | GET /reviews/<course>; the file in reviews/ | Learner-written text; the screen only catches injection wording | Remove the file and redeploy; reviews are never used for answers, so help-desk replies are unaffected |

## Deploy and roll back
- Deploy: build the image (Dockerfile), run the tests and both gates, push the image with a version tag, start it with HELPDESK_ENV=production and the key from the secret store, and run `python smoke.py <service URL>` before sending traffic to it.
- Roll back: start the previous version tag. The cache key includes the model and documents' version, so old and new answers never mix.
