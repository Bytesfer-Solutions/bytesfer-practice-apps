"""POST /orders/ask: the order agent behind the service, for a logged-in learner (the lesson's Challenge)."""
from contextlib import closing

from fastapi import Header
from fastapi.responses import JSONResponse

from agent import run_agent
from app import Question
from db import connect


def add_order_routes(app, tool_model, tokens, db_path):
    """tokens maps a login token to a learner's email (your real app gets this from its login system)."""

    @app.post("/orders/ask")
    def orders_ask(body: Question, authorization: str = Header(default="")):
        email = tokens.get(authorization.removeprefix("Bearer "))
        if email is None:
            return JSONResponse(status_code=401, content={"error": "unauthorized"})
        with closing(connect(db_path)) as conn:
            result = run_agent(body.question, conn, {"email": email}, tool_model)
        return {"answer": result["answer"], "steps": result["steps"], "flags": result["flags"]}
