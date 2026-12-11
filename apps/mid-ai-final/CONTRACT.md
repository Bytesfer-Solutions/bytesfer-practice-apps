# Help-desk assistant service: contract v1

## GET /health
200 {"status": "ok"}. No model and no database are called.

## POST /ask
Request: {"question": "<3 to 300 characters>"}
- 200 {"answer": "...", "citations": ["<chunk id>", ...], "status": "answered" | "dont_know" | "no_sources" | "rejected" | "blocked"}
- 422 the request does not follow this contract (FastAPI's validation error)
- 429 {"error": "rate_limited", "message": "..."} with header Retry-After (seconds): more than 5 questions in a minute
- 429 {"error": "daily_limit", "message": "..."}: the learner's tokens for today are used up
- 503 {"error": "budget", "message": "..."}: the service's rupee budget for today is used up
- 503 {"error": "model_unavailable", "message": "<the failure reply>"} the model call failed
- 504 {"error": "timeout", "message": "<the failure reply>"} no answer within the time limit
- 500 {"error": "internal", "request_id": "..."} anything else; details only in the log

Header X-Cache: hit or miss on 200 answers. A cache hit costs no tokens.
Learner identity: the X-Learner-Id header, for practice only (a real service takes it from the login).

## Every response
Header X-Request-ID. One log line per request: request id, method, path, status code, time in ms.
Questions and answers are never logged (they can contain personal data).
