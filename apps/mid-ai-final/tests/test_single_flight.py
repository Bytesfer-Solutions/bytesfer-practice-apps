"""Tests for the single-flight guard against cache stampedes (the lesson's Challenge)."""
import asyncio
import threading
import time

import httpx2

from app import create_app
from limits import SingleFlight
from practice_model import PracticeModel


def test_identical_requests_share_one_call():
    flights, calls = SingleFlight(), []

    async def make():
        calls.append(1)
        await asyncio.sleep(0.05)
        return "answer"

    async def main():
        return await asyncio.gather(*(flights.run("k", make) for _ in range(10)))

    results = asyncio.run(main())
    assert len(calls) == 1 and flights.started == 1
    assert [shared for _, shared in results].count(True) == 9
    assert {result for result, _ in results} == {"answer"}


def test_different_keys_do_not_wait_for_each_other():
    flights = SingleFlight()

    async def make():
        await asyncio.sleep(0.01)
        return "x"

    async def main():
        await asyncio.gather(flights.run("a", make), flights.run("b", make))

    asyncio.run(main())
    assert flights.started == 2 and flights.in_flight == {}


def test_a_failure_reaches_every_waiter_and_is_not_kept():
    flights = SingleFlight()

    async def broken():
        await asyncio.sleep(0.01)
        raise TimeoutError("model too slow")

    async def main():
        return await asyncio.gather(*(flights.run("k", broken) for _ in range(3)), return_exceptions=True)

    results = asyncio.run(main())
    assert all(isinstance(r, TimeoutError) for r in results)
    assert flights.in_flight == {}


class CountingSlowModel(PracticeModel):
    name = "counting-slow"

    def __init__(self):
        self.calls, self.lock = 0, threading.Lock()

    def ask(self, system, history, max_tokens=300):
        with self.lock:
            self.calls += 1
        time.sleep(0.2)
        return super().ask(system, history, max_tokens)


def test_ten_learners_asking_at_once_cost_one_model_call():
    model = CountingSlowModel()
    app = create_app(model)

    async def main():
        transport = httpx2.ASGITransport(app=app)
        async with httpx2.AsyncClient(transport=transport, base_url="http://test") as client:
            return await asyncio.gather(*(client.post("/ask", json={"question": "When is my receipt emailed?"},
                                                      headers={"X-Learner-Id": f"l{i}"}) for i in range(10)))

    responses = asyncio.run(main())
    assert model.calls == 1
    assert sorted(r.headers["X-Cache"] for r in responses) == ["miss"] + ["shared"] * 9
