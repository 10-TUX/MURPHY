"""MURPHY - Hybrid BM25 + Vector Retrieval (Reciprocal Rank Fusion).

Zero-dependency pure-Python BM25 scorer tuned for source code identifiers
(splits camelCase, snake_case, paths, and symbols) fused with dense FAISS
vector results using Reciprocal Rank Fusion (RRF).
"""

from __future__ import annotations

from collections import Counter
import math
import re

from langchain_core.documents import Document


_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")
_CAMEL_RE = re.compile(r"([a-z0-9])([A-Z])")
_STOP_WORDS = frozenset(
    {
        "the", "and", "for", "that", "this", "with", "from", "how", "what",
        "where", "when", "does", "are", "can", "you", "into", "your", "have",
        "will", "about", "there", "here", "tell", "show", "give", "please",
    }
)


def tokenize_code(text: str) -> list[str]:
    """Tokenize source code & natural-language queries while preserving exact identifiers."""
    tokens: list[str] = []
    for raw in _TOKEN_RE.findall(text):
        lower_raw = raw.lower()
        if len(lower_raw) < 2 or lower_raw in _STOP_WORDS:
            continue
        tokens.append(lower_raw)
        # Also split snake_case / camelCase so "sessionService" matches "session" & "service"
        expanded = _CAMEL_RE.sub(r"\1 \2", raw).replace("_", " ").lower().split()
        if len(expanded) > 1:
            for part in expanded:
                if len(part) >= 2 and part not in _STOP_WORDS:
                    tokens.append(part)
    return tokens


class BM25CodeIndex:
    """Lightweight in-memory BM25 index over chunked repository Documents."""

    def __init__(
        self,
        documents: list[Document],
        k1: float = 1.5,
        b: float = 0.75,
    ) -> None:
        self.documents = documents
        self.k1 = k1
        self.b = b
        self._doc_freqs: list[Counter[str]] = []
        self._doc_lens: list[int] = []
        df: Counter[str] = Counter()

        for doc in documents:
            source = str((doc.metadata or {}).get("source", ""))
            tf = Counter(tokenize_code(f"{source}\n{doc.page_content}"))
            self._doc_freqs.append(tf)
            self._doc_lens.append(sum(tf.values()))
            for term in tf:
                df[term] += 1

        self._n_docs = len(documents)
        self._avg_dl = (sum(self._doc_lens) / self._n_docs) if self._n_docs else 1.0
        self._idf: dict[str, float] = {
            term: math.log(1.0 + (self._n_docs - freq + 0.5) / (freq + 0.5))
            for term, freq in df.items()
        }

    def search(self, query: str, k: int = 8) -> list[Document]:
        if not self.documents or k <= 0:
            return []
        q_tokens = tokenize_code(query)
        if not q_tokens:
            return []

        scores: list[tuple[float, int]] = []
        for idx, tf in enumerate(self._doc_freqs):
            dl = self._doc_lens[idx]
            norm = 1.0 - self.b + self.b * (dl / self._avg_dl)
            score = 0.0
            for term in q_tokens:
                freq = tf.get(term)
                if not freq:
                    continue
                idf = self._idf.get(term, 0.0)
                score += idf * ((freq * (self.k1 + 1.0)) / (freq + self.k1 * norm))
            if score > 0.0:
                scores.append((score, idx))

        scores.sort(key=lambda item: item[0], reverse=True)
        return [self.documents[idx] for _, idx in scores[:k]]


def doc_identity(doc: Document) -> tuple[str | None, int | None, int | None, str]:
    meta = doc.metadata or {}
    return (
        meta.get("source"),
        meta.get("start_line"),
        meta.get("end_line"),
        doc.page_content[:80],
    )


def reciprocal_rank_fusion(
    *rankings: list[Document],
    k: int = 8,
    rrf_k: int = 60,
) -> list[Document]:
    """Fuse dense vector and sparse BM25 rankings using Reciprocal Rank Fusion."""
    scores: dict[tuple[str | None, int | None, int | None, str], float] = {}
    docs_by_key: dict[tuple[str | None, int | None, int | None, str], Document] = {}

    for ranking in rankings:
        for rank, doc in enumerate(ranking, start=1):
            key = doc_identity(doc)
            scores[key] = scores.get(key, 0.0) + 1.0 / (rrf_k + rank)
            docs_by_key.setdefault(key, doc)

    ordered = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    return [docs_by_key[key] for key, _ in ordered[:k]]


def extract_documents_from_vectorstore(vector_store: object) -> list[Document]:
    """Safely extract stored LangChain Documents from a FAISS VectorStoreService."""
    vs = getattr(vector_store, "vectorstore", None)
    docstore = getattr(vs, "docstore", None)
    mapping = getattr(docstore, "_dict", None)
    if isinstance(mapping, dict):
        return [doc for doc in mapping.values() if isinstance(doc, Document)]
    return []
