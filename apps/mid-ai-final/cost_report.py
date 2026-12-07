"""Cost per answer, measured on the golden set, projected to a day of traffic and compared with the budget."""
import json

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from practice_model import PracticeModel
from router import CascadeModel
from settings import DEFAULTS
from strong_model import StrongPracticeModel

QUESTIONS_PER_DAY = 2000 * 5      # assumption: 2,000 active learners, 5 questions each
CACHE_HIT_RATE = 0.79             # measured in the cached load test (317 hits of 400)
BUDGET = DEFAULTS["production"]["service_inr"]

embedder = PracticeEmbedder()
index = build_index("docs", embedder)
cases = json.load(open("eval/golden.json", encoding="utf-8"))
print(f"{'model':16} {'judged':>6} {'₹/answer':>9} {'₹/day, no cache':>16} {'₹/day, cache':>13}  budget ₹{BUDGET:.0f}")
for model in [PracticeModel(), StrongPracticeModel(), CascadeModel(PracticeModel(), StrongPracticeModel())]:
    report = evaluate(cases, index, embedder, model, PracticeJudge())
    per_answer = sum(r["usage"].get("cost_inr", 0) for r in report["rows"]) / len(cases)
    no_cache = per_answer * QUESTIONS_PER_DAY
    cached = no_cache * (1 - CACHE_HIT_RATE)
    print(f"{model.name:16} {report['judged_pass_rate']:6.2f} {per_answer:9.4f} {no_cache:16.2f} {cached:13.2f}"
          f"  {'over budget' if cached > BUDGET else 'within budget'}")
