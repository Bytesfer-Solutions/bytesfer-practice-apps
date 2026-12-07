# Mid-final starter: the help-desk assistant

This is the Bytesfer help-desk assistant as it stands at the end of Engineer Journey: Mid AI Engineer Projects, release v1.1.1. It is the starting point for Engineer Journey: Senior AI Engineer Projects. If you finished the Mid course with your own repository, keep yours; if your copy differs or is missing parts, start from this one.

It contains the retrieval and answer pipeline over the documents in `docs/`, the guards, the tools and the agent, the MCP server and client, routing between a cheap and a strong practice model, limits and budgets, the cache, tracing and the dashboard, self-service cancellations and course reviews, both evaluation gates, the CI workflow, the Dockerfile and the runbook.

## Python version

Python 3.12 or newer. This starter was checked from a clean clone on Python 3.13.3.

## Start your own repository from it

```text
git clone https://github.com/Bytesfer-Solutions/bytesfer-practice-apps
cp -R bytesfer-practice-apps/apps/mid-ai-final helpdesk
cd helpdesk
git init
git add .
git commit -m "Help desk v1.1.1 (Mid-final starter)"
git tag v1.1.1
```

## Install and test

```text
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q
python eval_gate.py
python quality_gate.py
```

You should see `135 passed`, then `Gate passed`, then `Quality gate passed`. They use the practice models in this repository, so no API key and no network are needed.

## What is not included

The documents you wrote yourself in the Junior and Mid courses (your SPEC.md, REVIEW.md files and WALKTHROUGH.md) are yours and are not part of this starter. The Senior lessons do not need them.

## Practice only

This is practice code with made-up data: made-up learners, orders and support documents, and practice models that stand in for real ones. Never put real learner data or a real API key into it.
