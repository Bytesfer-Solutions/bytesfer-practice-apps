"""More index tests (the lesson's Challenge)."""
from embedder import PracticeEmbedder
from ingest import build_index, load_documents, load_index, save_index

DOCS = "docs"


def test_every_document_has_an_updated_date():
    for doc in load_documents(DOCS):
        assert doc["updated"] is not None, f"{doc['source']} has no Updated: line"


def test_saved_index_loads_back_the_same(tmp_path):
    index = build_index(DOCS, PracticeEmbedder())
    path = tmp_path / "index.json"
    save_index(index, path)
    assert load_index(path) == index


def test_every_vector_has_length_one():
    for chunk in build_index(DOCS, PracticeEmbedder())["chunks"]:
        assert abs(sum(v * v for v in chunk["vector"]) - 1.0) < 0.001
