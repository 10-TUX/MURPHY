"""MURPHY - RAG Service

Combines retrieval, prompt construction, and LLM generation
into a single Retrieval-Augmented Generation pipeline.
"""

from dataclasses import dataclass
from langchain_core.documents import Document
from langchain_core.language_models import BaseChatModel
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import Runnable
from langchain_core.output_parsers import StrOutputParser
from langchain_core.messages import AIMessage, HumanMessage
from app.services.hybrid_retriever import (
    BM25CodeIndex,
    extract_documents_from_vectorstore,
    reciprocal_rank_fusion,
)
from app.services.llm_service import LLMService
from app.services.prompt_service import PromptService
from app.services.vector_store_service import VectorStoreService


_BROAD_QUERY_PHRASES: tuple[str, ...] = (
    "how it works",
    "how this works",
    "how does this",
    "how does it work",
    "how does the repo",
    "how does this repo",
    "how does the project",
    "how does this project",
    "how does the codebase",
    "how does this codebase",
    "in steps",
    "step by step",
    "step-by-step",
    "walk me through",
    "walkthrough",
    "overview",
    "architecture",
    "end to end",
    "end-to-end",
    "whole repo",
    "entire repo",
    "whole project",
    "entire project",
    "whole codebase",
    "entire codebase",
    "project structure",
    "repo structure",
    "folder structure",
    "big picture",
    "workflow",
    "data flow",
    "execution flow",
    "explain the repo",
    "explain this repo",
    "explain the project",
    "explain this project",
    "explain the codebase",
    "explain this codebase",
    "summarize the repo",
    "summarize this repo",
    "summarize the project",
    "summarize this project",
    "what does this repo",
    "what does this project",
    "what does this codebase",
)


@dataclass
class RAGResult:
    """Result returned by the RAG pipeline."""

    answer: str
    documents: list[Document]


class RAGService:
    """Service responsible for the MURPHY RAG pipeline."""

    def __init__(
        self,
        vector_store: VectorStoreService,
        llm: BaseChatModel | None = None,
        retriever: Runnable | None = None,
        top_k: int = 8,
        broad_top_k: int | None = None,
        search_type: str = "similarity",
        repository_overview: str = "",
        entrypoint_docs: list[Document] | None = None,
    ) -> None:
        """Initialize the RAG service."""

        self.vector_store = vector_store
        self.llm = llm if llm is not None else LLMService().get_llm()

        if top_k <= 0:
            raise ValueError("Top_k must be greater than 0.")
        if broad_top_k is not None and broad_top_k <= 0:
            raise ValueError("broad_top_k must be greater than 0.")

        self.top_k = top_k
        self.broad_top_k = broad_top_k if broad_top_k is not None else max(top_k, 14)
        self.search_type = search_type
        self.repository_overview = repository_overview.strip()
        self.entrypoint_docs = list(entrypoint_docs) if entrypoint_docs else []
        self._custom_retriever = retriever is not None
        self._broad_retriever: Runnable | None = None
        all_docs = (
            extract_documents_from_vectorstore(vector_store)
            if retriever is None
            else []
        )
        self._bm25_index: BM25CodeIndex | None = (
            BM25CodeIndex(all_docs) if all_docs else None
        )

        if retriever is not None:
            self.retriever = retriever
        elif search_type == "similarity":
            self.retriever = vector_store.get_retriever(k=top_k)
        else:
            self.retriever = vector_store.get_retriever(
                k=top_k,
                search_type=search_type,
            )

        self.prompt = PromptService.get_rag_prompt()
        self.chat_history: list[HumanMessage | AIMessage] = []

        self.chain = (
            {
                "context": lambda x: x["context"],
                "question": lambda x: x["question"],
                "chat_history": lambda x: self.chat_history,
            }
            | self.prompt
            | self.llm
            | StrOutputParser()
        )

    @staticmethod
    def is_broad_query(question: str) -> bool:
        """Return True when the user asks a whole-repository or step-by-step flow question."""
        normalized = " ".join(question.lower().split())
        if not normalized:
            return False
        return any(phrase in normalized for phrase in _BROAD_QUERY_PHRASES)

    @staticmethod
    def _doc_key(doc: Document) -> tuple[str | None, int | None, int | None, str]:
        meta = doc.metadata or {}
        return (
            meta.get("source"),
            meta.get("start_line"),
            meta.get("end_line"),
            doc.page_content[:80],
        )

    @classmethod
    def _dedupe_docs(cls, docs: list[Document]) -> list[Document]:
        seen: set[tuple[str | None, int | None, int | None, str]] = set()
        unique: list[Document] = []
        for doc in docs:
            key = cls._doc_key(doc)
            if key in seen:
                continue
            seen.add(key)
            unique.append(doc)
        return unique

    @staticmethod
    def _format_docs(docs: list[Document]) -> str:
        """Format documents for the RAG prompt."""
        formatted = []
        for doc in docs:
            source = doc.metadata.get("source")
            if source is None:
                formatted.append(doc.page_content)
                continue

            start_line = doc.metadata.get("start_line")
            end_line = doc.metadata.get("end_line")

            if start_line is not None and end_line is not None:
                citation = f"[{source}:{start_line}-{end_line}]"
                formatted.append(f"{citation}\n{doc.page_content}")
            else:
                formatted.append(f"[{source}]\n{doc.page_content}")

        return "\n\n".join(formatted)

    def _build_context(self, docs: list[Document]) -> str:
        """Combine optional repository architecture overview with retrieved code chunks."""
        chunks_text = self._format_docs(docs)
        if not self.repository_overview:
            return chunks_text
        if not chunks_text:
            return f"[REPOSITORY OVERVIEW & ARCHITECTURE MAP]\n{self.repository_overview}"
        return (
            "[REPOSITORY OVERVIEW & ARCHITECTURE MAP]\n"
            f"{self.repository_overview}\n\n"
            "[RETRIEVED CODE CHUNKS]\n"
            f"{chunks_text}"
        )

    def _get_broad_retriever(self) -> Runnable:
        if self._broad_retriever is None:
            try:
                self._broad_retriever = self.vector_store.get_retriever(
                    k=self.broad_top_k,
                    search_type="mmr",
                )
            except Exception:
                self._broad_retriever = self.retriever
        return self._broad_retriever

    def retrieve(self, question: str) -> list[Document]:
        """Retrieve relevant documents using hybrid BM25 + vector RRF, expanding for broad queries."""

        if not question.strip():
            return []

        broad = self.is_broad_query(question)
        target_k = self.broad_top_k if (broad and self.broad_top_k > self.top_k) else self.top_k

        if not self._custom_retriever and broad and self.broad_top_k > self.top_k:
            retrieved = self._get_broad_retriever().invoke(question)
        else:
            retrieved = self.retriever.invoke(question)

        # Fuse exact-identifier BM25 matches with dense vector hits using RRF
        if not self._custom_retriever and self._bm25_index is not None:
            bm25_hits = self._bm25_index.search(question, k=target_k)
            if bm25_hits:
                retrieved = reciprocal_rank_fusion(retrieved, bm25_hits, k=target_k)

        if broad and self.entrypoint_docs:
            return self._dedupe_docs([*self.entrypoint_docs, *retrieved])

        return retrieved

    def invoke(
        self,
        question: str,
        extra_docs: list[Document] | None = None,
    ):
        """Run the complete RAG pipeline and update conversation history."""

        if not question.strip():
            raise ValueError("Question cannot be empty.")

        documents = self.retrieve(question)
        if extra_docs:
            documents = self._dedupe_docs([*extra_docs, *documents])
        context = self._build_context(documents)
        response = self.chain.invoke(
            {
                "question": question,
                "context": context,
            }
        )
        self.chat_history.append(HumanMessage(content=question))
        self.chat_history.append(AIMessage(content=response))

        return RAGResult(answer=response, documents=documents)

    def stream_invoke(
        self,
        question: str,
        extra_docs: list[Document] | None = None,
    ):
        """Stream retrieved documents and answer tokens while updating history."""
        if not question.strip():
            raise ValueError("Question cannot be empty.")

        documents = self.retrieve(question)
        if extra_docs:
            documents = self._dedupe_docs([*extra_docs, *documents])
        context = self._build_context(documents)
        yield ("sources", documents)

        chunks: list[str] = []
        for token in self.chain.stream(
            {
                "question": question,
                "context": context,
            }
        ):
            if token:
                text = str(token)
                chunks.append(text)
                yield ("token", text)

        full_answer = "".join(chunks)
        self.chat_history.append(HumanMessage(content=question))
        self.chat_history.append(AIMessage(content=full_answer))
        yield ("done", full_answer)
