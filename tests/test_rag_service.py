from unittest.mock import MagicMock

import pytest
from langchain_core.documents import Document
from langchain_core.language_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.retrievers import BaseRetriever
from langchain_core.callbacks import CallbackManagerForRetrieverRun
from app.services.rag_service import RAGService


class FakeRetriever(BaseRetriever):
    """Simple retriever used for RAG service tests."""

    documents: list[Document]

    def _get_relevant_documents(
        self,
        query: str,
        *,
        run_manager: CallbackManagerForRetrieverRun,
    ) -> list[Document]:
        return self.documents


def create_rag_service() -> tuple[RAGService, FakeRetriever, FakeMessagesListChatModel]:
    """Create a RAG service with fake dependencies."""

    documents = [
        Document(
            page_content="def hello():\n    return 'Hello'",
            metadata={
                "source": "example.py",
                "start_line": 1,
                "end_line": 2,
            },
        )
    ]

    retriever = FakeRetriever(documents=documents)

    llm = FakeMessagesListChatModel(
        responses=[AIMessage(content="The hello function returns a greeting.")]
    )

    vector_store = MagicMock()

    service = RAGService(
        vector_store=vector_store,
        llm=llm,
        retriever=retriever,
    )

    return service, retriever, llm


def test_retrieve_returns_relevant_documents():
    """RAG service should retrieve documents from the retriever."""

    service, _, _ = create_rag_service()

    documents = service.retrieve("What does hello do?")

    assert len(documents) == 1
    assert documents[0].page_content.startswith("def hello")
    assert documents[0].metadata["source"] == "example.py"


def test_retrieve_empty_question_returns_empty_list():
    """Empty retrieval questions should return no documents."""

    service, _, _ = create_rag_service()

    assert service.retrieve("") == []
    assert service.retrieve("   ") == []


def test_invoke_runs_complete_rag_pipeline():
    """RAG service should retrieve context and generate an answer."""

    service, _, _ = create_rag_service()

    response = service.invoke("What does hello do?")

    assert response.answer == "The hello function returns a greeting."


def test_invoke_rejects_empty_question():
    """RAG invocation should reject empty questions."""

    service, _, _ = create_rag_service()

    with pytest.raises(ValueError, match="Question cannot be empty"):
        service.invoke("")


def test_invoke_rejects_whitespace_question():
    """RAG invocation should reject whitespace-only questions."""

    service, _, _ = create_rag_service()

    with pytest.raises(ValueError, match="Question cannot be empty"):
        service.invoke("   ")


def test_format_docs_includes_source_and_line_range():
    """Formatted context should include source and line metadata."""

    documents = [
        Document(
            page_content="def hello():\n    return 'Hello'",
            metadata={
                "source": "example.py",
                "start_line": 10,
                "end_line": 11,
            },
        )
    ]

    formatted = RAGService._format_docs(documents)

    assert formatted == ("[example.py:10-11]\n" "def hello():\n" "    return 'Hello'")


def test_format_docs_supports_multiple_documents():
    """Multiple documents should be separated clearly."""

    documents = [
        Document(
            page_content="def first():\n    pass",
            metadata={
                "source": "first.py",
                "start_line": 1,
                "end_line": 2,
            },
        ),
        Document(
            page_content="def second():\n    pass",
            metadata={
                "source": "second.py",
                "start_line": 5,
                "end_line": 6,
            },
        ),
    ]

    formatted = RAGService._format_docs(documents)

    assert "[first.py:1-2]" in formatted
    assert "[second.py:5-6]" in formatted
    assert "\n\n[second.py:5-6]\ndef second()" in formatted


def test_format_docs_does_not_fabricate_line_numbers():
    """Missing line metadata should not produce fake line numbers."""

    documents = [
        Document(
            page_content="def hello():\n    pass",
            metadata={
                "source": "example.py",
            },
        )
    ]

    formatted = RAGService._format_docs(documents)

    assert formatted == ("[example.py]\n" "def hello():\n" "    pass")
    assert ":1-1" not in formatted


def test_format_docs_handles_missing_source():
    """Missing source metadata should not produce a fabricated citation."""

    documents = [
        Document(
            page_content="def hello():\n    pass",
            metadata={
                "start_line": 1,
                "end_line": 2,
            },
        )
    ]

    formatted = RAGService._format_docs(documents)

    assert formatted == ("def hello():\n" "    pass")


def test_format_docs_handles_empty_documents():
    """Empty document lists should produce empty context."""

    assert RAGService._format_docs([]) == ""


def test_chat_history_starts_empty():
    """A new RAG service should have no conversation history."""

    service, _, _ = create_rag_service()

    assert service.chat_history == []


def test_invoke_updates_chat_history():
    """A successful invocation should store the user question and AI response."""

    service, _, _ = create_rag_service()

    response = service.invoke("What does hello do?")

    assert len(service.chat_history) == 2

    assert isinstance(service.chat_history[0], HumanMessage)
    assert service.chat_history[0].content == "What does hello do?"

    assert isinstance(service.chat_history[1], AIMessage)
    assert service.chat_history[1].content == response.answer


def test_chat_history_preserves_message_order():
    """Conversation history should preserve human → AI ordering."""

    service, _, _ = create_rag_service()

    service.invoke("What does hello do?")

    assert service.chat_history[0].type == "human"
    assert service.chat_history[1].type == "ai"


def test_end_to_end_rag_pipeline():
    """The complete RAG pipeline should retrieve context and generate an answer."""

    documents = [
        Document(
            page_content=(
                "class UserService:\n"
                "    def get_user(self, user_id):\n"
                "        return self.repository.find(user_id)"
            ),
            metadata={
                "source": "app/services/user_service.py",
                "start_line": 10,
                "end_line": 12,
            },
        ),
        Document(
            page_content=(
                "class UserRepository:\n"
                "    def find(self, user_id):\n"
                "        return self.db.query(user_id)"
            ),
            metadata={
                "source": "app/repositories/user_repository.py",
                "start_line": 20,
                "end_line": 22,
            },
        ),
    ]

    retriever = FakeRetriever(documents=documents)

    llm = FakeMessagesListChatModel(
        responses=[
            AIMessage(
                content=("UserService retrieves a user through " "UserRepository.")
            )
        ]
    )

    vector_store = MagicMock()

    service = RAGService(
        vector_store=vector_store,
        llm=llm,
        retriever=retriever,
    )

    response = service.invoke("How does UserService retrieve a user?")

    assert response.answer == (
        "UserService retrieves a user through " "UserRepository."
    )

    assert len(service.chat_history) == 2
    assert service.chat_history[0].content == ("How does UserService retrieve a user?")
    assert service.chat_history[1].content == response.answer


def test_end_to_end_context_contains_retrieved_metadata():
    """Retrieved documents should become citation-ready RAG context."""

    documents = [
        Document(
            page_content="def calculate_total(items):\n    return sum(items)",
            metadata={
                "source": "app/utils/calculator.py",
                "start_line": 15,
                "end_line": 16,
            },
        )
    ]

    retriever = FakeRetriever(documents=documents)

    llm = FakeMessagesListChatModel(
        responses=[AIMessage(content="The function calculates the total of the items.")]
    )
    service = RAGService(
        vector_store=MagicMock(),
        llm=llm,
        retriever=retriever,
    )

    response = service.invoke("What does calculate_total do?")

    assert response.answer == ("The function calculates the total of the items.")

    formatted_context = service._format_docs(
        service.retrieve("What does calculate_total do?")
    )
    assert "[app/utils/calculator.py:15-16]" in formatted_context
    assert "def calculate_total(items):" in formatted_context


def test_rag_service_passes_top_k_to_retriever():
    """RAG service should pass top_k to the vector store retriever."""

    vector_store = MagicMock()

    llm = FakeMessagesListChatModel(responses=[AIMessage(content="test response")])

    RAGService(
        vector_store=vector_store,
        llm=llm,
        top_k=6,
    )

    vector_store.get_retriever.assert_called_once_with(k=6)


def test_rag_service_rejects_invalid_top_k():
    """RAG service should reject non-positive top_k values."""

    vector_store = MagicMock()

    llm = FakeMessagesListChatModel(responses=[AIMessage(content="test response")])

    with pytest.raises(ValueError, match="Top_k must be greater than 0"):
        RAGService(
            vector_store=vector_store,
            llm=llm,
            top_k=0,
        )


def test_invoke_returns_retrieved_documents():
    documents = [
        Document(
            page_content="def hello(): pass",
            metadata={
                "source": "main.py",
                "start_line": 1,
                "end_line": 1,
            },
        )
    ]

    retriever = MagicMock()
    retriever.invoke.return_value = documents

    llm = FakeMessagesListChatModel(responses=[AIMessage(content="Hello explanation")])

    rag_service = RAGService(
        vector_store=MagicMock(),
        llm=llm,
        retriever=retriever,
    )

    result = rag_service.invoke("What does hello do?")

    assert result.answer == "Hello explanation"
    assert result.documents == documents
    retriever.invoke.assert_called_once_with("What does hello do?")


def test_is_broad_query_detects_overview_and_step_questions():
    assert RAGService.is_broad_query("How does this repository work? Tell me in steps")
    assert RAGService.is_broad_query("Give me an architecture overview")
    assert RAGService.is_broad_query("Walk me through the workflow end to end")
    assert not RAGService.is_broad_query("What does calculate_total do?")
    assert not RAGService.is_broad_query("Where is SessionService defined?")
    assert not RAGService.is_broad_query("")


def test_broad_query_uses_expanded_mmr_retriever_and_entrypoints():
    normal_doc = Document(
        page_content="def helper(): pass",
        metadata={"source": "utils.py", "start_line": 1, "end_line": 1},
    )
    entrypoint_doc = Document(
        page_content="# Demo Repo\nEntry point.",
        metadata={"source": "README.md", "start_line": 1, "end_line": 2},
    )

    focused_retriever = MagicMock()
    focused_retriever.invoke.return_value = [normal_doc]

    broad_retriever = MagicMock()
    broad_retriever.invoke.return_value = [normal_doc, entrypoint_doc]

    vector_store = MagicMock()
    vector_store.get_retriever.side_effect = [focused_retriever, broad_retriever]

    llm = FakeMessagesListChatModel(
        responses=[AIMessage(content="Step 1: Start in README.md.")]
    )

    rag = RAGService(
        vector_store=vector_store,
        llm=llm,
        top_k=8,
        broad_top_k=14,
        search_type="mmr",
        repository_overview="Repository: demo\nFile tree:\n- README.md\n- utils.py",
        entrypoint_docs=[entrypoint_doc],
    )

    result = rag.invoke("How does this repo work step by step?")

    assert result.answer == "Step 1: Start in README.md."
    assert result.documents[0].metadata["source"] == "README.md"
    # Deduplicated: entrypoint_doc + normal_doc (not 3 copies)
    assert len(result.documents) == 2
    assert vector_store.get_retriever.call_count == 2
    vector_store.get_retriever.assert_any_call(k=8, search_type="mmr")
    vector_store.get_retriever.assert_any_call(k=14, search_type="mmr")


def test_build_context_prepends_repository_overview():
    doc = Document(
        page_content="def start(): pass",
        metadata={"source": "main.py", "start_line": 1, "end_line": 1},
    )
    rag = RAGService(
        vector_store=MagicMock(),
        llm=FakeMessagesListChatModel(responses=[AIMessage(content="ok")]),
        retriever=FakeRetriever(documents=[doc]),
        repository_overview="Repository: sample\nSupported files: 2",
    )

    context = rag._build_context([doc])

    assert "[REPOSITORY OVERVIEW & ARCHITECTURE MAP]" in context
    assert "Repository: sample" in context
    assert "[RETRIEVED CODE CHUNKS]" in context
    assert "[main.py:1-1]" in context


def test_rag_service_rejects_invalid_broad_top_k():
    with pytest.raises(ValueError, match="broad_top_k must be greater than 0"):
        RAGService(
            vector_store=MagicMock(),
            llm=FakeMessagesListChatModel(responses=[AIMessage(content="ok")]),
            broad_top_k=0,
        )


def test_invoke_prepends_extra_docs_and_deduplicates():
    retrieved_doc = Document(
        page_content="def helper(): pass",
        metadata={"source": "utils.py", "start_line": 1, "end_line": 1},
    )
    attached_doc = Document(
        page_content="def target(): return 42",
        metadata={"source": "target.py", "start_line": 1, "end_line": 1},
    )
    rag = RAGService(
        vector_store=MagicMock(),
        llm=FakeMessagesListChatModel(responses=[AIMessage(content="Returns 42.")]),
        retriever=FakeRetriever(documents=[retrieved_doc, attached_doc]),
    )

    result = rag.invoke("Explain target.py", extra_docs=[attached_doc])

    assert result.answer == "Returns 42."
    assert result.documents[0].metadata["source"] == "target.py"
    assert len(result.documents) == 2
