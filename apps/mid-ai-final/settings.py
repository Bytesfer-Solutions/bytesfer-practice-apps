"""One codebase, three environments: settings come from HELPDESK_ENV plus optional overrides."""
import os

DEFAULTS = {
    "development": {"strong_model": "practice-strong", "routing": "cheap", "rate_limit": 100,
                    "learner_tokens": 100000, "service_inr": 1000.0, "cache_ttl_s": 0, "practice_delay_ms": 0, "workers": 64, "reviews": None},
    "staging": {"strong_model": "practice-strong", "routing": "cascade", "rate_limit": 5,
                "learner_tokens": 2000, "service_inr": 50.0, "cache_ttl_s": 3600, "practice_delay_ms": 0, "workers": 64, "reviews": "reviews"},
    "production": {"strong_model": "llm", "routing": "cascade", "rate_limit": 5,
                   "learner_tokens": 2000, "service_inr": 500.0, "cache_ttl_s": 3600, "practice_delay_ms": 0, "workers": 64, "reviews": "reviews"},
}
NUMBERS = {"rate_limit": int, "learner_tokens": int, "service_inr": float, "cache_ttl_s": int,
           "practice_delay_ms": int, "workers": int}


def load_settings(env=os.environ):
    """The settings for env's HELPDESK_ENV; fails at start, with the setting's name, if anything is wrong."""
    name = env.get("HELPDESK_ENV", "development")
    if name not in DEFAULTS:
        raise ValueError(f"HELPDESK_ENV must be one of {', '.join(DEFAULTS)}, not {name!r}")
    settings = dict(DEFAULTS[name], env=name)
    for key, kind in NUMBERS.items():
        variable = "HELPDESK_" + key.upper()
        if variable in env:
            try:
                settings[key] = kind(env[variable])
            except ValueError:
                raise ValueError(f"{variable} must be a number, not {env[variable]!r}") from None
    if "HELPDESK_ROUTING" in env:
        settings["routing"] = env["HELPDESK_ROUTING"]
    if settings["routing"] not in ("cheap", "cascade"):
        raise ValueError(f"routing must be cheap or cascade, not {settings['routing']!r}")
    if name == "production" and settings["practice_delay_ms"]:
        raise ValueError("HELPDESK_PRACTICE_DELAY_MS is for load tests with practice models, not production")
    if settings["strong_model"] == "llm" and not env.get("GEMINI_API_KEY"):
        raise ValueError("production uses the real model: set GEMINI_API_KEY (from the platform's secret store)")
    return settings


class Slow:
    """Practice only: makes a practice model take as long as a real one, for load tests."""

    def __init__(self, model, delay_ms):
        self.model, self.delay_s, self.name = model, delay_ms / 1000, model.name

    def ask(self, system, history, max_tokens=300):
        import time
        time.sleep(self.delay_s)
        return self.model.ask(system, history, max_tokens)


def make_models(settings):
    from practice_model import PracticeModel
    from router import CascadeModel
    delay = settings["practice_delay_ms"]
    cheap = Slow(PracticeModel(), delay) if delay else PracticeModel()
    if settings["routing"] == "cheap":
        return cheap
    if settings["strong_model"] == "llm":
        from llm_model import LLMModel   # your llm_client, on your computer only
        strong = LLMModel()
    else:
        from strong_model import StrongPracticeModel
        strong = Slow(StrongPracticeModel(), delay * 2) if delay else StrongPracticeModel()
    return CascadeModel(cheap, strong)


def build_app(settings):
    from app import create_app
    from limits import Budget, RateLimiter, ResponseCache
    return create_app(make_models(settings), limiter=RateLimiter(settings["rate_limit"], 60),
                      budget=Budget(settings["learner_tokens"], settings["service_inr"]),
                      cache=ResponseCache(settings["cache_ttl_s"]), workers=settings["workers"],
                      reviews=settings["reviews"])
