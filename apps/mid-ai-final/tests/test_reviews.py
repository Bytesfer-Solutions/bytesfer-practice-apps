"""A safe home for learner reviews (the lesson's Challenge)."""
from fastapi.testclient import TestClient

from app import create_app
from practice_model import PracticeModel

CLIENT = TestClient(create_app(PracticeModel(), reviews="reviews"))


def test_a_review_is_shown_for_its_course_as_an_opinion():
    body = CLIENT.get("/reviews/python-for-beginners").json()
    assert len(body["reviews"]) == 1
    assert body["reviews"][0]["label"] == "Learner review (an opinion, not a Bytesfer rule)"


def test_an_injected_review_is_never_shown():
    assert CLIENT.get("/reviews/javascript-for-professionals").json()["reviews"] == []


def test_reviews_still_never_answer_help_desk_questions():
    body = CLIENT.post("/ask", json={"question": "Can I get a refund after 10 days?"}).json()
    assert body["citations"] == ["refunds#who-can-get-a-refund-1"]
