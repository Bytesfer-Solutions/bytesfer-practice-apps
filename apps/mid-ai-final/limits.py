"""Production limits for the service: requests per minute, tokens per day, a rupee budget, and a response cache."""
import asyncio
import hashlib
import math
import re
import time
from collections import defaultdict, deque

PRICE_PER_1K = {"in": 0.10, "out": 0.40}   # practice prices in rupees, made up for this course
PRICES = {"practice-model": PRICE_PER_1K, "practice-strong": {"in": 0.50, "out": 2.00}}


def cost_inr(model_name, tokens_in, tokens_out):
    price = PRICES.get(model_name, PRICE_PER_1K)
    return tokens_in / 1000 * price["in"] + tokens_out / 1000 * price["out"]


class RateLimiter:
    """At most max_requests per learner in any window_s seconds (a sliding window)."""

    def __init__(self, max_requests=5, window_s=60, clock=time.monotonic):
        self.max_requests, self.window_s, self.clock = max_requests, window_s, clock
        self.calls = defaultdict(deque)

    def allow(self, key):
        """(True, 0) or (False, seconds until the oldest call leaves the window)."""
        now, calls = self.clock(), self.calls[key]
        while calls and now - calls[0] >= self.window_s:
            calls.popleft()
        if len(calls) >= self.max_requests:
            return False, math.ceil(self.window_s - (now - calls[0]))
        calls.append(now)
        return True, 0


class Budget:
    """Tokens per learner per day, and rupees for the whole service per day."""

    def __init__(self, learner_tokens=2000, service_inr=50.0, today=lambda: time.strftime("%Y-%m-%d")):
        self.learner_tokens, self.service_inr, self.today = learner_tokens, service_inr, today
        self.used_tokens, self.spent_inr = defaultdict(int), defaultdict(float)

    def check(self, key):
        """None if the request may call the model, else ("learner" or "service", message)."""
        day = self.today()
        if self.spent_inr[day] >= self.service_inr:
            return "service", "The help desk has reached today's budget. Please try again tomorrow."
        if self.used_tokens[(day, key)] >= self.learner_tokens:
            return "learner", "You have reached today's limit of questions. Please try again tomorrow."
        return None

    def record(self, key, tokens_in, tokens_out, cost=None):
        day = self.today()
        self.used_tokens[(day, key)] += tokens_in + tokens_out
        self.spent_inr[day] += cost_inr("practice-model", tokens_in, tokens_out) if cost is None else cost


def normalise(question):
    return " ".join(re.findall(r"[a-z0-9₹]+", question.lower()))


def docs_version(index):
    """A short fingerprint of the indexed text: it changes whenever a document changes."""
    text = "".join(c["id"] + c["text"] for c in index["chunks"])
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


class ResponseCache:
    """Answers kept for ttl_s seconds, keyed by question, documents version and model."""

    def __init__(self, ttl_s=3600, clock=time.monotonic):
        self.ttl_s, self.clock, self.items = ttl_s, clock, {}

    def key(self, question, version, model_name):
        return (normalise(question), version, model_name)

    def get(self, key):
        item = self.items.get(key)
        if item and self.clock() - item[0] < self.ttl_s:
            return item[1]
        return None

    def put(self, key, result):
        if result["status"] in ("answered", "dont_know", "no_sources"):   # never cache failures or blocked answers
            self.items[key] = (self.clock(), result)


class SingleFlight:
    """Identical requests that arrive while the first is still computing wait for its result."""

    def __init__(self):
        self.in_flight = {}
        self.started = 0

    async def run(self, key, make):
        """(result, shared): shared is True when this request waited for another one's call."""
        if key in self.in_flight:
            return await asyncio.shield(self.in_flight[key]), True
        self.started += 1
        task = asyncio.ensure_future(make())
        self.in_flight[key] = task
        try:
            return await task, False
        finally:
            self.in_flight.pop(key, None)
