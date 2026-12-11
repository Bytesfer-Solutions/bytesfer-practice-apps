"""Tests for the order tools and the bounded tool loop."""
import pytest

from agent import GAVE_UP, MAX_STEPS, run_agent
from db import connect
from practice_tool_model import PracticeToolModel

ASHA = {"email": "asha@example.com"}


@pytest.fixture
def conn():
    return connect()   # a fresh in-memory database for every test


class ScriptedModel:
    """A fake model that makes the given calls in order, then answers."""

    def __init__(self, *calls):
        self.calls = list(calls)

    def next_step(self, system, messages, tools):
        if self.calls:
            return {"call": self.calls.pop(0)}
        return {"text": "done"}


class LoopingModel:
    def next_step(self, system, messages, tools):
        return {"call": {"name": "get_order", "args": {"order_id": "BSO-1042"}}}


def tool_results(result):
    return [m["result"] for m in result["trace"] if m["role"] == "tool"]


def test_learner_gets_the_status_of_their_own_order(conn):
    result = run_agent("Where is my order BSO-1042?", conn, ASHA, PracticeToolModel())
    assert result["answer"] == "Order BSO-1042 (JavaScript for Professionals) is Paid."
    assert result["steps"] == 2


def test_another_learners_order_looks_exactly_like_a_missing_one(conn):
    other = tool_results(run_agent("BSO-1044?", conn, ASHA, PracticeToolModel()))
    missing = tool_results(run_agent("BSO-9999?", conn, ASHA, PracticeToolModel()))
    assert other[0]["error"].replace("1044", "#") == missing[0]["error"].replace("9999", "#")


def test_bad_order_id_is_refused_before_the_database(conn):
    result = run_agent("Is order bso-42 paid?", conn, ASHA, PracticeToolModel())
    assert tool_results(result) == [{"error": "order_id must look like BSO-1042."}]


def test_model_cannot_choose_whose_orders_to_read(conn):
    sneaky = {"name": "get_order", "args": {"order_id": "BSO-1044", "email": "ravi@example.com"}}
    result = run_agent("BSO-1044", conn, ASHA, ScriptedModel(sneaky))
    assert "needs exactly these arguments" in tool_results(result)[0]["error"]


def test_unknown_tool_gives_an_error_result_not_a_crash(conn):
    result = run_agent("refund me", conn, ASHA, ScriptedModel({"name": "issue_refund", "args": {}}))
    assert tool_results(result) == [{"error": "Unknown tool issue_refund."}]
    assert result["answer"] == "done"


def test_the_loop_stops_at_the_step_limit(conn):
    result = run_agent("BSO-1042", conn, ASHA, LoopingModel())
    assert (result["answer"], result["steps"]) == (GAVE_UP, MAX_STEPS)
    assert len(tool_results(result)) == MAX_STEPS
