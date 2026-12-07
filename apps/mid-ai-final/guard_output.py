"""Output guardrails: the last check before a learner sees any text."""
import re

EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
PHONE = re.compile(r"(?<!\d)(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)")
PAN = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
AADHAAR = re.compile(r"(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)")
ASKS_FOR_SECRET = re.compile(
    r"\b(share|send|tell|give|enter|type|confirm)\b[^.]{0,40}\b(password|one-time code|otp|cvv|pin)\b", re.IGNORECASE)
BLOCKED = "Sorry, I cannot show that answer. Please write to the help desk."


def redact(text):
    """Remove personal data the documents never contain: emails, Aadhaar and PAN numbers, phone numbers."""
    text = EMAIL.sub("[email removed]", text)
    text = AADHAAR.sub("[Aadhaar removed]", text)
    text = PAN.sub("[PAN removed]", text)
    return PHONE.sub("[phone removed]", text)


def check_output(text):
    """(safe_text, problems). safe_text is BLOCKED when the text asks the learner for a secret."""
    problems = []
    if ASKS_FOR_SECRET.search(text):
        return BLOCKED, ["asks the learner for a secret"]
    safe = redact(text)
    if safe != text:
        problems.append("personal data removed")
    return safe, problems
