"""Cheap first, strong when needed: a cascade behind the same ask() interface as any model."""
import re

from limits import cost_inr


def needs_escalation(text):
    """The cheap model gave up, or replied without any citation the answer check could accept."""
    return text.strip() == "DONT_KNOW" or not re.search(r"\[[a-z0-9-]+#[a-z0-9-]+\]", text)


class CascadeModel:
    name = "cascade"

    def __init__(self, cheap, strong):
        self.cheap, self.strong = cheap, strong
        self.escalations = 0

    def ask(self, system, history, max_tokens=300):
        first = self.cheap.ask(system, history, max_tokens)
        cost = cost_inr(self.cheap.name, first["tokens_in"], first["tokens_out"])
        if not needs_escalation(first["text"]):
            return dict(first, cost_inr=cost, route=self.cheap.name)
        self.escalations += 1
        second = self.strong.ask(system, history, max_tokens)
        cost += cost_inr(self.strong.name, second["tokens_in"], second["tokens_out"])
        return dict(second, tokens_in=first["tokens_in"] + second["tokens_in"],
                    tokens_out=first["tokens_out"] + second["tokens_out"], cost_inr=cost, route=self.strong.name)
