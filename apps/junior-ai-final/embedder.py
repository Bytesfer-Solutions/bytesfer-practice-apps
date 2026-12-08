"""Practice embeddings: a deterministic stand-in for a real embedding model."""
import hashlib
import math
import re

STOP_WORDS = {"a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "is", "are", "be", "can", "you", "your", "it", "my", "i", "do", "how", "what", "when", "with", "by", "as", "at", "from", "this", "that"}


def words(text):
    found = re.findall(r"[a-z0-9₹]+", text.lower())
    return [w.removesuffix("s") if len(w) > 3 else w for w in found if w not in STOP_WORDS]


class PracticeEmbedder:
    """Hashes each word into one of `dim` slots. Not AI: similar texts share words, so they share slots."""

    name = "practice-hash-256"

    def __init__(self, dim=256):
        self.dim = dim

    def embed(self, text):
        vector = [0.0] * self.dim
        for word in words(text):
            slot = int(hashlib.md5(word.encode()).hexdigest(), 16) % self.dim
            vector[slot] += 1.0
        length = math.sqrt(sum(v * v for v in vector)) or 1.0
        return [round(v / length, 6) for v in vector]


def cosine(a, b):
    return sum(x * y for x, y in zip(a, b))
