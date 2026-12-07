"""Who may decide a refund request (the lesson's Challenge)."""
from datetime import date

from agent import run_agent
from approvals import decide_as
from db import connect
from practice_tool_model import PracticeToolModel

TODAY = date(2026, 11, 26)


def asha_requests_a_refund():
    conn = connect()
    run_agent("Please refund BSO-1042", conn, {"email": "asha@example.com"}, PracticeToolModel())
    return conn


def test_a_learner_cannot_decide():
    conn = asha_requests_a_refund()
    ravi = {"email": "ravi@example.com", "role": "learner"}
    assert decide_as(conn, 1, ravi, True, TODAY) == {"error": "Only a support lead can decide refund requests."}


def test_a_lead_cannot_decide_their_own_request():
    conn = asha_requests_a_refund()
    asha_as_lead = {"email": "asha@example.com", "role": "support_lead"}
    assert decide_as(conn, 1, asha_as_lead, True, TODAY) == {"error": "You cannot decide your own request."}


def test_another_lead_can_decide():
    conn = asha_requests_a_refund()
    lead = {"email": "lead@bytesfer.example", "role": "support_lead"}
    assert decide_as(conn, 1, lead, True, TODAY) == {"status": "approved", "order_id": "BSO-1042"}
