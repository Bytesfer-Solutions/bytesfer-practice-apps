"""Tests for list_my_orders (the lesson's Challenge)."""
from agent import run_agent
from db import connect
from practice_tool_model import PracticeToolModel
from tools import run_tool


def test_asha_sees_only_her_orders_newest_first():
    result = run_tool(connect(), {"email": "asha@example.com"}, "list_my_orders", {})
    assert [o["order_id"] for o in result["orders"]] == ["BSO-1043", "BSO-1042", "BSO-1041"]


def test_ravi_sees_only_his_orders():
    result = run_tool(connect(), {"email": "ravi@example.com"}, "list_my_orders", {})
    assert {o["order_id"] for o in result["orders"]} == {"BSO-1044", "BSO-1045"}


def test_list_my_orders_takes_no_arguments():
    result = run_tool(connect(), {"email": "asha@example.com"}, "list_my_orders", {"email": "ravi@example.com"})
    assert "error" in result


def test_the_agent_lists_my_orders():
    result = run_agent("Show my orders", connect(), {"email": "ravi@example.com"}, PracticeToolModel())
    assert result["answer"] == "Your recent orders: BSO-1044 Paid; BSO-1045 Refund requested."
