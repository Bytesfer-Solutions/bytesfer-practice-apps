"""The help-desk assistant as a small web service (see CONTRACT.md)."""
import asyncio
import functools
import logging
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from answer import FAILED, answer
from embedder import PracticeEmbedder
from ingest import build_index
from reviews import course_reviews
from limits import Budget, RateLimiter, ResponseCache, SingleFlight, docs_version

log = logging.getLogger("helpdesk.service")


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=300)


class Answer(BaseModel):
    answer: str
    citations: list[str]
    status: str


def public(result):
    """Only the contract's fields: never usage, problems or anything internal."""
    return {"answer": result["answer"], "citations": result["citations"], "status": result["status"]}


def create_app(model, docs="docs", timeout_s=10.0, limiter=None, budget=None, cache=None, workers=64, reviews=None):
    embedder = PracticeEmbedder()
    index = build_index(docs, embedder, reviews=reviews)
    limiter, budget, cache = limiter or RateLimiter(), budget or Budget(), cache or ResponseCache()
    version = docs_version(index)
    model_name = getattr(model, "name", type(model).__name__)
    pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="model")   # model calls block: give them room
    flights = SingleFlight()
    app = FastAPI(title="Bytesfer help-desk assistant", version="1.0")
    app.state.flights = flights

    @app.middleware("http")
    async def request_log(request: Request, call_next):
        request_id = uuid.uuid4().hex[:8]
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:                      # a bug: full details in the log, none for the caller
            log.exception("%s unexpected error", request_id)
            response = JSONResponse(status_code=500, content={"error": "internal", "request_id": request_id})
        ms = (time.perf_counter() - started) * 1000
        log.info("%s %s %s %s %.0fms", request_id, request.method, request.url.path, response.status_code, ms)
        response.headers["X-Request-ID"] = request_id
        return response

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/reviews/{course}")
    def reviews_for(course: str):
        return {"course": course, "reviews": course_reviews(index, course)}

    @app.get("/usage")
    def usage(request: Request):
        learner = request.headers.get("X-Learner-Id") or request.client.host
        day = budget.today()
        used = budget.used_tokens[(day, learner)]
        return {"learner": learner, "tokens_used": used, "tokens_left": max(0, budget.learner_tokens - used),
                "service_spent_inr": round(budget.spent_inr[day], 4)}

    @app.post("/ask", response_model=Answer)
    async def ask(body: Question, request: Request):
        learner = request.headers.get("X-Learner-Id") or request.client.host   # practice identity only
        allowed, retry_after = limiter.allow(learner)
        if not allowed:
            return JSONResponse(status_code=429, headers={"Retry-After": str(retry_after)},
                                content={"error": "rate_limited", "message": "Too many questions. Please wait a minute."})
        key = cache.key(body.question, version, model_name)
        cached = cache.get(key)
        if cached:
            return JSONResponse(content=public(cached), headers={"X-Cache": "hit"})
        over = budget.check(learner)
        if over:
            kind, message = over
            return JSONResponse(status_code=429 if kind == "learner" else 503,
                                content={"error": "daily_limit" if kind == "learner" else "budget", "message": message})
        try:
            call = functools.partial(answer, body.question, index, embedder, model)
            result, shared = await flights.run(key, lambda: asyncio.wait_for(
                asyncio.get_running_loop().run_in_executor(pool, call), timeout=timeout_s))
        except TimeoutError:
            return JSONResponse(status_code=504, content={"error": "timeout", "message": FAILED})
        if result["status"] == "model_error":
            return JSONResponse(status_code=503, content={"error": "model_unavailable", "message": FAILED})
        if shared:                             # another request paid for this answer
            return JSONResponse(content=public(result), headers={"X-Cache": "shared"})
        usage = result.get("usage", {"in": 0, "out": 0})
        budget.record(learner, usage["in"], usage["out"], usage.get("cost_inr"))
        cache.put(key, result)
        return JSONResponse(content=public(result), headers={"X-Cache": "miss"})

    return app
