"""The help-desk assistant as a small web service (see CONTRACT.md)."""
import asyncio
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from answer import FAILED, answer
from embedder import PracticeEmbedder
from ingest import build_index

log = logging.getLogger("helpdesk.service")


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=300)


class Answer(BaseModel):
    answer: str
    citations: list[str]
    status: str


def create_app(model, docs="docs", timeout_s=10.0):
    embedder = PracticeEmbedder()
    index = build_index(docs, embedder)
    app = FastAPI(title="Bytesfer help-desk assistant", version="1.0")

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

    @app.post("/ask", response_model=Answer)
    async def ask(body: Question):
        try:
            result = await asyncio.wait_for(
                asyncio.to_thread(answer, body.question, index, embedder, model), timeout=timeout_s)
        except TimeoutError:
            return JSONResponse(status_code=504, content={"error": "timeout", "message": FAILED})
        if result["status"] == "model_error":
            return JSONResponse(status_code=503, content={"error": "model_unavailable", "message": FAILED})
        return result

    return app
