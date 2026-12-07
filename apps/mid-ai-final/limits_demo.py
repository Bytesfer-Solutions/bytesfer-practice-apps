"""The limits at work, with a fake clock so the run is the same every time."""
from fastapi.testclient import TestClient

from app import create_app
from limits import Budget, RateLimiter, ResponseCache
from practice_model import PracticeModel


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


clock = FakeClock()
budget = Budget(learner_tokens=200, service_inr=50.0, today=lambda: "2026-11-26")
app = create_app(PracticeModel(), limiter=RateLimiter(5, 60, clock), budget=budget, cache=ResponseCache(3600, clock))
client = TestClient(app)


def ask(learner, question):
    r = client.post("/ask", json={"question": question}, headers={"X-Learner-Id": learner})
    body = r.json()
    print(f"{learner:5} {r.status_code}  {r.headers.get('X-Cache') or '-':4}  "
          f"{body.get('status') or body.get('error')}"
          + (f"  Retry-After {r.headers['Retry-After']}" if "Retry-After" in r.headers else ""))


for _ in range(6):
    ask("asha", "How long is a password reset link valid?")
clock.now += 61
ask("asha", "How long is a password reset link valid?")
for question in ["How long is a password reset link valid?", "Can one order have 12 seats?",
                 "When is my receipt emailed?", "Do I need to install an app to study?",
                 "Which payment methods can I use at checkout?"]:
    ask("ravi", question)
print(f"tokens used today: asha {budget.used_tokens[('2026-11-26', 'asha')]}, "
      f"ravi {budget.used_tokens[('2026-11-26', 'ravi')]}; spent ₹{budget.spent_inr['2026-11-26']:.4f}")
