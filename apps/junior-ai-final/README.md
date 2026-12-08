# Junior-final starter: the help-desk assistant

This is the Bytesfer help-desk assistant as it stands at the end of Engineer Journey: Junior AI Engineer Projects, release v1.0 (72 tests). It is the starting point for Engineer Journey: Mid AI Engineer Projects. If you finished the Junior course with your own repository, keep yours; if your copy differs or is missing parts, start from this one.

## Python version

Python 3.12 or newer. This starter was checked from a clean copy on Python 3.15.

## Start your own repository from it

```text
git clone https://github.com/Bytesfer-Solutions/bytesfer-practice-apps
cp -R bytesfer-practice-apps/apps/junior-ai-final helpdesk
cd helpdesk
git init
git add .
git commit -m "Help desk v1.0 (Junior-final starter)"
git tag v1.0.0
```

## Install and test

```text
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q
python eval_gate.py
```

You should see `72 passed`, then `Gate passed`. They use the practice models in this repository, so no API key and no network are needed.

## What is yours, not the starter's

The documents you wrote yourself in the Junior course (your SPEC.md and WALKTHROUGH.md) are yours and are not part of this starter; the Mid lessons do not need them. `REVIEW.md` here is a sample of the Junior review, kept so the repository matches the Junior course.

## Practice only

This is practice code with made-up data: made-up learners, orders and support documents, and practice models that stand in for real ones. Never put real learner data or a real API key into it.

## About the project (the Junior README)


Answers learners' help-desk questions from six policy documents, with checked
citations, and handles order questions with a small agent: order lookup and
refund requests that wait for a support lead. Built as three projects.

## Run it
pip install -r requirements.txt
python ingest.py                         build the index
python ask.py "Can I get a refund after 10 days?"
uvicorn main:app --port 8000             the service (CONTRACT.md)
HELPDESK_MODEL=llm ...                   the real model via llm_client (18+)

## Tests (72) and the gate
Index 8, answers 10, report 4, agent and tools 10, safety and roles 11,
bad arguments and failing database 11, MCP 4, service 10, gate 4.
Eval gate on every push: recall@3 1.00, MRR 0.90, refusals 1.00;
answers 0.80 with 2 known failures (practice model word counting).

## Safety
Identity from the session or token only; every argument checked; refunds
queued for a support lead and rules re-checked at decision time;
injection screens backed by code limits and an obedient-model test.

## Known gaps and next steps
Measure the real model with the same gate; add a model client timeout;
rate limits per learner; put the service online (Shipping AI Apps).
