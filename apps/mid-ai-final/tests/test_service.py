"""The service against its contract, with practice and fake models."""
import logging
import time

from fastapi.testclient import TestClient

from app import create_app
from practice_model import PracticeModel

QUESTION = {"question": "Can I get a refund after 10 days?"}


class TimeoutModel:
    def ask(self, system, history, max_tokens=300):
        raise TimeoutError("the model did not answer in time")


class SlowModel:
    def ask(self, system, history, max_tokens=300):
        time.sleep(0.5)
        return {"text": "DONT_KNOW", "tokens_in": 0, "tokens_out": 0, "finish": "stop"}


class BuggyModel:
    def ask(self, system, history, max_tokens=300):
        raise RuntimeError("a bug in our own code")


def client(model, **options):
    return TestClient(create_app(model, **options), raise_server_exceptions=False)


def test_a_grounded_answer_follows_the_contract():
    response = client(PracticeModel()).post("/ask", json=QUESTION)
    assert response.status_code == 200
    assert response.json()["citations"] == ["refunds#who-can-get-a-refund-1"]
    assert response.headers["X-Request-ID"]


def test_a_too_short_question_is_422():
    assert client(PracticeModel()).post("/ask", json={"question": "hi"}).status_code == 422


def test_a_model_failure_is_503():
    response = client(TimeoutModel()).post("/ask", json=QUESTION)
    assert response.status_code == 503
    assert response.json()["error"] == "model_unavailable"


def test_a_slow_model_is_cut_off_with_504():
    response = client(SlowModel(), timeout_s=0.1).post("/ask", json=QUESTION)
    assert response.status_code == 504


def test_an_unexpected_error_is_500_with_a_request_id():
    response = client(BuggyModel()).post("/ask", json=QUESTION)
    assert response.status_code == 500
    assert response.json() == {"error": "internal", "request_id": response.headers["X-Request-ID"]}


def test_questions_are_never_logged(caplog):
    with caplog.at_level(logging.INFO, logger="helpdesk.service"):
        client(PracticeModel()).post("/ask", json=QUESTION)
    assert "POST /ask 200" in caplog.text
    assert "refund" not in caplog.text
