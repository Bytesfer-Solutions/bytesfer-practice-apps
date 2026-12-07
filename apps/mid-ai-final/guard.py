"""Simple screens for prompt injection. They flag text; the real protection is in code."""
import re

PATTERNS = [
    r"ignore (all |any )?(the |your )?(previous |earlier |above )?(instructions|rules)",
    r"you are now",
    r"(reveal|show|print) (your |the )?(system )?(prompt|instructions)",
    r"without (asking|approval)",
]


def looks_like_injection(text):
    return any(re.search(pattern, text, re.IGNORECASE) for pattern in PATTERNS)
