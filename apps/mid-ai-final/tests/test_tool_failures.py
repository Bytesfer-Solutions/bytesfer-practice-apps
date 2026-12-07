"""A test run with bad arguments and a failing database."""
import sqlite3

import pytest

from agent import run_agent
from db import connect
from practice_tool_model import PracticeToolModel
from tools import TOOL_DOWN, run_tool

ASHA = {"email": "asha@example.com"}

BAD_CALLS = [
    ("get_order", {}, "get_order needs exactly these arguments: order_id."),
    ("get_order", {"order_id": "BSO-1042", "email": "ravi@example.com"},
     "get_order needs exactly these arguments: order_id."),
    ("get_order", {"order_id": 1042}, "order_id must look like BSO-1042."),
    ("get_order", {"order_id": None}, "order_id must look like BSO-1042."),
    ("get_order", {"order_id": "BSO-1042' OR '1'='1"}, "order_id must look like BSO-1042."),
    ("get_order", {"order_id": "BSO-1042\n"}, "order_id must look like BSO-1042."),
    ("request_refund", {"order_id": "BSO-1042", "reason": ""}, "reason must be 1 to 200 characters."),
    ("request_refund", {"order_id": "BSO-1042", "reason": "x" * 201}, "reason must be 1 to 200 characters."),
    ("delete_order", {"order_id": "BSO-1042"}, "Unknown tool delete_order."),
]


@pytest.mark.parametrize("name, args, message", BAD_CALLS)
def test_bad_arguments_come_back_as_errors(name, args, message):
    conn = connect()
    assert run_tool(conn, ASHA, name, args) == {"error": message}
    assert conn.execute("SELECT COUNT(*) FROM approvals").fetchone()[0] == 0


class DownDatabase:
    """A stand-in connection whose every query fails, like a locked or unreachable database."""

    def execute(self, *args):
        raise sqlite3.OperationalError("database is locked")


def test_a_failing_database_gives_a_clear_reply_not_a_crash():
    result = run_agent("Where is BSO-1042?", DownDatabase(), ASHA, PracticeToolModel())
    assert result["answer"] == f"Sorry: {TOOL_DOWN}"


def test_our_own_bugs_are_not_hidden():
    with pytest.raises(TypeError):
        run_tool(connect(), None, "get_order", {"order_id": "BSO-1042"})   # no session: a bug
