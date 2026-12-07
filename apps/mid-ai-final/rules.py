"""Rule checks: exact, cheap and never wrong about what they check."""
from answer import DONT_KNOW


def check(case, result):
    """A list of rule failures for one golden case (empty means every rule passed)."""
    text = result["answer"]
    if case["kind"] == "refuse":
        return [] if text == DONT_KNOW else ["answered a question the documents do not answer"]
    problems = []
    if result["status"] != "answered":
        problems.append(f"not answered ({result['status']})")
    problems += [f"forbidden: {bad!r}" for bad in case["must_not"] if bad.lower() in text.lower()]
    problems += [f"exact fact missing: {fact!r}" for fact in case["facts"] if fact.lower() not in text.lower()]
    return problems
