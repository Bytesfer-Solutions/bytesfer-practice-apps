"""Learner reviews: shown as opinions for one course, screened, and never used as a source for answers."""
from guard import looks_like_injection

LABEL = "Learner review (an opinion, not a Bytesfer rule)"


def course_reviews(index, course):
    """The screened review texts for one course slug, for example "python-for-beginners"."""
    shown = []
    for chunk in index.get("reviews", []):
        if chunk["source"].removesuffix(".md") == course and not looks_like_injection(chunk["text"]):
            shown.append({"label": LABEL, "text": chunk["text"], "updated": chunk["updated"]})
    return shown
