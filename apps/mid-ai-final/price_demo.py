"""What the budget records for the golden set with the cascade: one price for all tokens, or each model's price."""
import json

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from limits import Budget
from practice_model import PracticeModel
from router import CascadeModel
from strong_model import StrongPracticeModel

embedder = PracticeEmbedder()
cases = json.load(open("eval/golden.json", encoding="utf-8"))
report = evaluate(cases, build_index("docs", embedder), embedder,
                  CascadeModel(PracticeModel(), StrongPracticeModel()), PracticeJudge())
one_price, per_model = Budget(today=lambda: "d"), Budget(today=lambda: "d")
for row in report["rows"]:
    usage = row["usage"]
    if usage:
        one_price.record("asha", usage["in"], usage["out"])                       # every token at the cheap price
        per_model.record("asha", usage["in"], usage["out"], usage["cost_inr"])    # what was really spent
print(f"one price for all tokens: ₹{one_price.spent_inr['d']:.4f}")
print(f"each model's own price:   ₹{per_model.spent_inr['d']:.4f}")
