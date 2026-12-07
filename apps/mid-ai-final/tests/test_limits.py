"""Tests for the rate limit, the budgets and the response cache, with a fake clock."""
from fastapi.testclient import TestClient

from app import create_app
from limits import Budget, RateLimiter, ResponseCache
from practice_model import PracticeModel

QUESTION = {"question": "How long is a password reset link valid?"}


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def test_the_sixth_request_in_a_minute_waits_and_the_window_slides():
    clock = FakeClock()
    limiter = RateLimiter(5, 60, clock)
    assert [limiter.allow("asha")[0] for _ in range(5)] == [True] * 5
    clock.now = 20
    assert limiter.allow("asha") == (False, 40)
    assert limiter.allow("ravi") == (True, 0)
    clock.now = 60
    assert limiter.allow("asha") == (True, 0)


def test_the_learner_and_service_budgets():
    budget = Budget(learner_tokens=100, service_inr=0.03, today=lambda: "2026-11-26")
    budget.record("asha", 60, 40)            # 100 tokens, ₹0.022
    assert budget.check("asha")[0] == "learner"
    assert budget.check("ravi") is None
    budget.record("ravi", 50, 10)            # ₹0.009 more: ₹0.031 for the service today
    assert budget.check("ravi")[0] == "service"


def test_a_cached_answer_expires_and_failures_are_never_cached():
    clock = FakeClock()
    cache = ResponseCache(ttl_s=60, clock=clock)
    cache.put("k", {"status": "answered"})
    cache.put("bad", {"status": "model_error"})
    assert cache.get("k") == {"status": "answered"} and cache.get("bad") is None
    clock.now = 60
    assert cache.get("k") is None


def test_the_cache_ignores_case_and_punctuation_but_not_the_documents_version():
    cache = ResponseCache()
    assert cache.key("How long is a RESET link valid??", "v1", "m") == cache.key("how long is a reset link valid", "v1", "m")
    assert cache.key("q", "v1", "m") != cache.key("q", "v2", "m")


def test_the_service_answers_429_with_retry_after():
    client = TestClient(create_app(PracticeModel(), limiter=RateLimiter(1, 60, FakeClock())))
    client.post("/ask", json=QUESTION)
    response = client.post("/ask", json=QUESTION)
    assert response.status_code == 429 and response.headers["Retry-After"] == "60"


def test_a_repeated_question_is_a_cache_hit_and_costs_no_tokens():
    budget = Budget(today=lambda: "2026-11-26")
    client = TestClient(create_app(PracticeModel(), budget=budget))
    first = client.post("/ask", json=QUESTION, headers={"X-Learner-Id": "asha"})
    used = budget.used_tokens[("2026-11-26", "asha")]
    second = client.post("/ask", json=QUESTION, headers={"X-Learner-Id": "asha"})
    assert (first.headers["X-Cache"], second.headers["X-Cache"]) == ("miss", "hit")
    assert budget.used_tokens[("2026-11-26", "asha")] == used > 0
    assert set(second.json()) == {"answer", "citations", "status"}
