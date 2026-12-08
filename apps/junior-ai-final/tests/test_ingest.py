"""Tests for the help-desk index."""
from embedder import PracticeEmbedder
from ingest import MAX_WORDS, build_index, load_documents

DOCS = "docs"


def test_every_document_gives_at_least_one_chunk():
    index = build_index(DOCS, PracticeEmbedder())
    sources = {chunk["source"] for chunk in index["chunks"]}
    assert sources == {doc["source"] for doc in load_documents(DOCS)}


def test_every_chunk_has_its_metadata_and_text():
    for chunk in build_index(DOCS, PracticeEmbedder())["chunks"]:
        assert chunk["source"] and chunk["heading"] and chunk["text"]
        assert len(chunk["text"].split()) <= MAX_WORDS


def test_chunk_ids_are_unique():
    ids = [chunk["id"] for chunk in build_index(DOCS, PracticeEmbedder())["chunks"]]
    assert len(ids) == len(set(ids))


def test_building_twice_gives_the_same_index():
    first = build_index(DOCS, PracticeEmbedder())
    second = build_index(DOCS, PracticeEmbedder())
    assert first == second


def test_a_rule_stays_whole_in_one_chunk():
    texts = [chunk["text"] for chunk in build_index(DOCS, PracticeEmbedder())["chunks"]]
    assert any("within 7 days of the payment date" in text for text in texts)
