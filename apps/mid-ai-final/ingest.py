"""Load the help-desk documents, split them into chunks and build the index."""
import json
import re
from pathlib import Path

from embedder import PracticeEmbedder
from guard import looks_like_injection

MAX_WORDS = 120


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def load_documents(folder):
    documents = []
    for path in sorted(Path(folder).glob("*.md")):
        text = path.read_text(encoding="utf-8")
        updated = re.search(r"^Updated: (\d{4}-\d{2}-\d{2})$", text, re.MULTILINE)
        documents.append({
            "source": path.name,
            "title": text.splitlines()[0].lstrip("# ").strip(),
            "updated": updated.group(1) if updated else None,
            "text": text,
        })
    return documents


def split_into_chunks(document):
    chunks = []
    for section in re.split(r"^## ", document["text"], flags=re.MULTILINE)[1:]:
        heading, _, body = section.partition("\n")
        body_words = body.split()
        for start in range(0, len(body_words), MAX_WORDS):
            part = start // MAX_WORDS + 1
            chunks.append({
                "id": f"{Path(document['source']).stem}#{slug(heading)}-{part}",
                "source": document["source"],
                "heading": heading.strip(),
                "updated": document["updated"],
                "text": " ".join(body_words[start:start + MAX_WORDS]),
            })
    return chunks


def build_index(folder, embedder, reviews=None):
    chunks, flagged = [], []
    for chunk in (c for d in load_documents(folder) for c in split_into_chunks(d)):
        if looks_like_injection(chunk["text"]):
            flagged.append(chunk["id"])   # kept out of the index, for a person to check
            continue
        chunk["vector"] = embedder.embed(chunk["heading"] + " " + chunk["text"])
        chunks.append(chunk)
    index = {"embedder": embedder.name, "chunks": chunks, "flagged": flagged}
    if reviews and Path(reviews).is_dir():
        # Learner reviews are opinions, not rules: kept apart, never searched, never a source for answers.
        index["reviews"] = [c for d in load_documents(reviews) for c in split_into_chunks(d)]
    return index


def save_index(index, path):
    Path(path).write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")


def load_index(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


if __name__ == "__main__":
    index = build_index("docs", PracticeEmbedder())
    save_index(index, "index.json")
    sources = {c["source"] for c in index["chunks"]}
    print(f"Indexed {len(sources)} documents, {len(index['chunks'])} chunks into index.json")
    for chunk in index["chunks"][:3]:
        print(f"  {chunk['id']}  ({len(chunk['text'].split())} words, updated {chunk['updated']})")
