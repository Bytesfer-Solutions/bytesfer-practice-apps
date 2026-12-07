"""One shared cache, two deploys: the refund rule changes from 7 to 14 days between them."""
import shutil
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from app import create_app
from limits import ResponseCache
from practice_model import PracticeModel

QUESTION = {"question": "Can I get a refund after 10 days?"}


def new_docs(folder):
    shutil.copytree("docs", folder)
    path = Path(folder) / "refunds.md"
    path.write_text(path.read_text(encoding="utf-8").replace("within 7 days", "within 14 days"), encoding="utf-8")
    return folder


def run(cache, label):
    old = TestClient(create_app(PracticeModel(), docs="docs", cache=cache))
    print(label, "deploy 1:", old.post("/ask", json=QUESTION).json()["answer"][:62])
    with tempfile.TemporaryDirectory() as tmp:
        new = TestClient(create_app(PracticeModel(), docs=new_docs(tmp + "/docs"), cache=cache))
        r = new.post("/ask", json=QUESTION)
        print(label, "deploy 2:", r.json()["answer"][:62], f"(X-Cache {r.headers['X-Cache']})")


class KeyWithoutVersion(ResponseCache):
    def key(self, question, version, model_name):
        return super().key(question, "any-version", model_name)


run(KeyWithoutVersion(), "without version:")
run(ResponseCache(), "with version:   ")
