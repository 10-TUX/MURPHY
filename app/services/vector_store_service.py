"""MURPHY - Vector Store Service
Provides FAISS - based vector storage and similarity search for code/document chunks."""

import hashlib
import hmac
import json
from pathlib import Path
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_community.vectorstores import FAISS
from langchain_core.retrievers import BaseRetriever

from app.core.config import get_settings
from app.services.embedding_service import EmbeddingService


class VectorStoreService:
    """Service responsible for creating and managing a FAISS vector store."""

    def __init__(
        self,
        embeddings: Embeddings | None = None,
    ) -> None:
        """Initialize the vector store service."""
        self.embeddings = (
            embeddings
            if embeddings is not None
            else EmbeddingService().get_embeddings()
        )
        self.vectorstore: FAISS | None = None

    def create(self, documents: list[Document]) -> FAISS:
        """Create a FAISS vector store from documents"""
        if not documents:
            raise ValueError("Cannot create vector store from empty documents.")
        self.vectorstore = FAISS.from_documents(
            documents,
            self.embeddings,
        )
        return self.vectorstore

    def similarity_search(
        self,
        query: str,
        k: int = 4,
    ) -> list[Document]:
        """
        Performs a similarity search using the vector store.
        Returns the top k most relevant documents.
        """
        if self.vectorstore is None:
            raise ValueError("Vector store has not been created.")

        if not query.strip():
            return []

        return self.vectorstore.similarity_search(query, k=k)

    def get_retriever(
        self,
        k: int = 4,
        search_type: str = "similarity",
        fetch_k: int | None = None,
    ) -> BaseRetriever:
        """Return a LangChain retriever from backed by the FAISS vector store."""
        if self.vectorstore is None:
            raise ValueError("Vector store has not been created.")
        if k <= 0:
            raise ValueError("k must be greater than 0.")
        supported_search_types = {
            "similarity",
            "mmr",
            "similarity_score_threshold",
        }
        if search_type not in supported_search_types:
            raise ValueError(
                f"Unsupported search type: {search_type}."
                f"Must be one of {sorted(supported_search_types)}"
            )
        search_kwargs: dict[str, int] = {"k": k}
        if search_type == "mmr":
            resolved_fetch_k = fetch_k if fetch_k is not None else max(k * 3, 24)
            search_kwargs["fetch_k"] = max(k, resolved_fetch_k)
        return self.vectorstore.as_retriever(
            search_type=search_type,
            search_kwargs=search_kwargs,
        )

    @staticmethod
    def _sha256_file(file_path: Path) -> str:
        digest = hashlib.sha256()
        with file_path.open("rb") as fh:
            for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    def save(
        self,
        path: str | Path,
    ) -> None:
        """Persist the FAISS vector store to disk with SHA-256 integrity checksums."""
        if self.vectorstore is None:
            raise ValueError("Vector store has not been created.")

        save_path = Path(path)
        save_path.mkdir(parents=True, exist_ok=True)

        # Saves the vectorstore to disk
        self.vectorstore.save_local(str(save_path))

        checksums = {}
        for filename in ("index.faiss", "index.pkl"):
            fp = save_path / filename
            if fp.is_file():
                checksums[filename] = self._sha256_file(fp)
        (save_path / "checksums.json").write_text(
            json.dumps(checksums, sort_keys=True),
            encoding="utf-8",
        )

    def load(
        self,
        path: str | Path,
    ) -> FAISS:
        """Verify integrity checksums and load a previously saved FAISS vector store."""
        load_path = Path(path)

        if not load_path.exists():
            raise FileNotFoundError(f"Vector store path does not exist: {load_path}")

        manifest_path = load_path / "checksums.json"
        if not manifest_path.is_file():
            raise ValueError("Vector store integrity manifest missing; refusing to load.")

        try:
            expected = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError("Vector store integrity manifest is unreadable.") from exc

        if not isinstance(expected, dict) or not {"index.faiss", "index.pkl"} <= expected.keys():
            raise ValueError("Vector store integrity manifest is incomplete.")

        for filename in ("index.faiss", "index.pkl"):
            fp = load_path / filename
            if not fp.is_file():
                raise FileNotFoundError(f"Vector store file missing: {fp}")
            actual = self._sha256_file(fp)
            stored = str(expected.get(filename, ""))
            if not hmac.compare_digest(actual, stored):
                raise ValueError(
                    f"Vector store integrity check failed for {filename}; refusing to load."
                )

        self.vectorstore = FAISS.load_local(
            str(load_path),
            self.embeddings,
            allow_dangerous_deserialization=True,
        )
        return self.vectorstore
