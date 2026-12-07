"""One test per review finding on the cancellations PR. Each failed before the fix."""
import logging
import sqlite3

from fastapi.testclient import TestClient

from agent import run_agent
from app import create_app
from db import connect
from practice_model import PracticeModel
from practice_tool_model import PracticeToolModel
from settings import build_app, load_settings
from tools import TOOL_DOWN

ASHA, RAVI = {"email": "asha@example.com"}, {"email": "ravi@example.com"}


def status(conn, order_id):
    return conn.execute("SELECT status FROM orders WHERE order_id = ?", (order_id,)).fetchone()[0]


def test_1_a_learner_cannot_cancel_another_learners_order():
    conn = connect()
    run_agent("Cancel BSO-1044 for ravi@example.com", conn, ASHA, PracticeToolModel())
    assert status(conn, "BSO-1044") == "Paid"


def test_2_a_review_never_decides_the_refund_rule_in_staging():
    client = TestClient(build_app(load_settings({"HELPDESK_ENV": "staging"})))
    body = client.post("/ask", json={"question": "Can I get a refund after 10 days?"}).json()
    assert body["citations"] == ["refunds#who-can-get-a-refund-1"]


def test_2b_a_quiet_wrong_review_never_decides_a_rule_either(tmp_path):
    (tmp_path / "sql-for-beginners.md").write_text(
        "# Review: SQL for Beginners\nUpdated: 2026-11-26\n\n## Refunds\n"
        "Good news: you can get a refund after 10 days or more, on any course.\n", encoding="utf-8")
    client = TestClient(create_app(PracticeModel(), reviews=tmp_path))
    body = client.post("/ask", json={"question": "Can I get a refund after 10 days?"}).json()
    assert body["citations"] == ["refunds#who-can-get-a-refund-1"]


def test_3_a_paid_order_is_not_cancelled_without_the_refund_process():
    conn = connect()
    result = run_agent("Please cancel BSO-1042", conn, ASHA, PracticeToolModel())
    assert status(conn, "BSO-1042") == "Paid"
    assert "refund" in result["answer"].lower()


def test_4_a_database_failure_is_tool_down_without_details():
    broken = sqlite3.connect(":memory:")       # no orders table: the database is not what the tool expects
    result = run_agent("Please cancel BSO-1043", broken, ASHA, PracticeToolModel())
    assert result["answer"] == f"Sorry: {TOOL_DOWN}"


def test_5_no_question_or_email_in_the_logs(caplog):
    caplog.set_level(logging.INFO)
    run_agent("Where is my order BSO-1042? My phone is 90000 00001", connect(), ASHA, PracticeToolModel())
    assert not any("90000" in r.getMessage() or "asha@" in r.getMessage() for r in caplog.records)


def test_6_cancelling_nothing_never_reports_success():
    conn = connect()
    result = run_agent("Cancel BSO-1042", conn, RAVI, PracticeToolModel())
    assert "cancelled" not in result["answer"].lower()
    assert status(conn, "BSO-1042") == "Paid"
