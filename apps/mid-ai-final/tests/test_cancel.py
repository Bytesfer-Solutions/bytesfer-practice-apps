"""Cancelling an order (Kiran's tests for the new tool)."""
from agent import run_agent
from db import connect
from practice_tool_model import PracticeToolModel


def test_asha_can_cancel_her_order_whose_payment_failed():
    conn = connect()
    result = run_agent("Please cancel BSO-1043", conn, {"email": "asha@example.com"}, PracticeToolModel())
    assert result["answer"] == "Order BSO-1043 is cancelled."
    assert conn.execute("SELECT status FROM orders WHERE order_id = 'BSO-1043'").fetchone()[0] == "Cancelled"
