"""Tests for GET /usage (the lesson's Challenge)."""
from fastapi.testclient import TestClient

from app import create_app
from limits import Budget
from practice_model import PracticeModel

TODAY = "2026-11-26"


def client_and_budget():
    budget = Budget(learner_tokens=2000, today=lambda: TODAY)
    return TestClient(create_app(PracticeModel(), budget=budget)), budget


def test_a_new_learner_has_used_nothing():
    client, _ = client_and_budget()
    body = client.get("/usage", headers={"X-Learner-Id": "asha"}).json()
    assert body == {"learner": "asha", "tokens_used": 0, "tokens_left": 2000, "service_spent_inr": 0.0}


def test_a_question_uses_tokens_and_shows_in_usage():
    client, budget = client_and_budget()
    client.post("/ask", json={"question": "When is my receipt emailed?"}, headers={"X-Learner-Id": "asha"})
    body = client.get("/usage", headers={"X-Learner-Id": "asha"}).json()
    assert body["tokens_used"] == budget.used_tokens[(TODAY, "asha")] > 0
    assert body["tokens_left"] == 2000 - body["tokens_used"]
    assert body["service_spent_inr"] > 0


def test_one_learner_never_sees_another_learners_usage():
    client, _ = client_and_budget()
    client.post("/ask", json={"question": "When is my receipt emailed?"}, headers={"X-Learner-Id": "asha"})
    body = client.get("/usage", headers={"X-Learner-Id": "ravi"}).json()
    assert body["learner"] == "ravi" and body["tokens_used"] == 0
