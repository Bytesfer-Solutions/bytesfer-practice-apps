"""The real model, through your llm_client from Building with LLM APIs (on your computer only)."""
import os

from llm_client import ask


class LLMModel:
    def __init__(self, provider=None):
        self.provider = provider or os.environ.get("LLM_PROVIDER", "gemini")
        self.name = self.provider

    def ask(self, system, history, max_tokens=300):
        return ask(self.provider, system, history, max_tokens)
