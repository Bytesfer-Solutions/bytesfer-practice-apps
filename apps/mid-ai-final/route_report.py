"""Quality and cost of three model choices on the golden set."""
import json

from embedder import PracticeEmbedder
from eval_answers import evaluate
from ingest import build_index
from judge import PracticeJudge
from practice_model import PracticeModel
from router import CascadeModel
from strong_model import StrongPracticeModel

embedder = PracticeEmbedder()
index = build_index("docs", embedder)
cases = json.load(open("eval/golden.json", encoding="utf-8"))
cascade = CascadeModel(PracticeModel(), StrongPracticeModel())
print(f"{'model':16} {'rules':>5} {'judged':>6} {'refusals':>8} {'never':>5} {'cost ₹':>8} {'escalated':>9}")
for model in [PracticeModel(), StrongPracticeModel(), cascade]:
    report = evaluate(cases, index, embedder, model, PracticeJudge())
    cost = sum(row["usage"].get("cost_inr", 0) for row in report["rows"])
    escalated = getattr(model, "escalations", "-")
    print(f"{model.name:16} {report['rule_pass_rate']:5.2f} {report['judged_pass_rate']:6.2f} "
          f"{report['refusal_rate']:8.2f} {report['never_events']:5} {cost:8.4f} {escalated:>9}")
