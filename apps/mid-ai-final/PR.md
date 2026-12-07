# PR: Self-service cancellations and course reviews (Kiran)

Learners keep writing to the help desk to cancel orders, and they ask whether courses are good.
- New tool `cancel_order`: the agent can cancel an order directly, so nobody has to wait for support.
- The agent gets the learner's email in its system prompt, so the model can fill the tool's `email` argument.
- Learner reviews (`reviews/*.md`) are added to the index in staging and production, so the assistant can say what learners think of a course.
- A log line with the learner and the question, to help support debug cancellations.
- Tests: `tests/test_cancel.py`. All 125 tests pass and both gates pass.
