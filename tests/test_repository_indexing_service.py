from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from langchain_core.embeddings import FakeEmbeddings
from langchain_core.language_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage
from app.services.vector_store_service import VectorStoreService
from app.services.indexing_service import IndexingService
from app.models.parsed_file import ParsedFile
from app.services.rag_service import RAGService
from app.services.repository_indexing_service import RepositoryIndexingService


@pytest.fixture(autouse=True)
def mock_llm_service():
    """Mock LLMService so creating RAGService does not require Google API credentials."""
    with patch("app.services.rag_service.LLMService") as mock:
        mock.return_value.get_llm.return_value = MagicMock()
        yield mock


def create_test_repository(tmp_path: Path) -> Path:
    """Create a small test repository."""

    repository = tmp_path / "test_repo"
    repository.mkdir()

    (repository / "main.py").write_text(
        "def hello():\n" "    return 'Hello MURPHY'\n",
        encoding="utf-8",
    )

    (repository / "README.md").write_text(
        "# MURPHY\n" "AI codebase assistant.\n",
        encoding="utf-8",
    )

    (repository / "image.png").write_bytes(b"not a supported source file")

    return repository


def test_parse_file_uses_python_parser(tmp_path):
    repository = create_test_repository(tmp_path)

    service = RepositoryIndexingService()

    parsed_file = service.parse_file(
        repository / "main.py",
        repository,
    )

    assert isinstance(parsed_file, ParsedFile)
    assert parsed_file.file_path == "main.py"
    assert parsed_file.language == "python"


def test_parse_file_uses_generic_parser_for_other_files(tmp_path):
    repository = create_test_repository(tmp_path)

    service = RepositoryIndexingService()

    parsed_file = service.parse_file(
        repository / "README.md",
        repository,
    )

    assert isinstance(parsed_file, ParsedFile)
    assert parsed_file.file_path == "README.md"


def test_parse_repository_parses_supported_files(tmp_path):
    repository = create_test_repository(tmp_path)

    service = RepositoryIndexingService()

    parsed_files = service.parse_repository(repository)

    assert len(parsed_files) == 2

    file_paths = {parsed_file.file_path for parsed_file in parsed_files}

    assert file_paths == {
        "main.py",
        "README.md",
    }


def test_index_repository_delegates_to_indexing_service(tmp_path):
    repository = create_test_repository(tmp_path)

    indexing_service = MagicMock()
    indexing_service.index.return_value = "fake-vector-store"

    service = RepositoryIndexingService(
        indexing_service=indexing_service,
    )

    result = service.index_repository(repository)

    assert result == "fake-vector-store"

    indexing_service.index.assert_called_once()

    parsed_files = indexing_service.index.call_args.args[0]

    assert len(parsed_files) == 2
    assert all(isinstance(parsed_file, ParsedFile) for parsed_file in parsed_files)


def test_index_repository_rejects_empty_repository(tmp_path):
    repository = tmp_path / "empty_repo"
    repository.mkdir()

    service = RepositoryIndexingService()

    try:
        service.index_repository(repository)
        assert False, "Expected ValueError"
    except ValueError as exc:
        assert str(exc) == "No supported files found in repository."


def test_build_rag_service_creates_rag_service(tmp_path):
    repository = create_test_repository(tmp_path)

    indexing_service = MagicMock()

    vector_store_service = MagicMock()
    indexing_service.vector_store_service = vector_store_service
    indexing_service.index.return_value = MagicMock()

    service = RepositoryIndexingService(
        indexing_service=indexing_service,
    )

    rag_service = service.build_rag_service(repository)

    assert isinstance(rag_service, RAGService)

    assert rag_service.vector_store is vector_store_service

    indexing_service.index.assert_called_once()

    parsed_files = indexing_service.index.call_args.args[0]

    assert len(parsed_files) == 2
    assert all(isinstance(parsed_file, ParsedFile) for parsed_file in parsed_files)


def test_index_repository_builds_real_vector_store(tmp_path):
    """Repository indexing should build a real FAISS vector store."""

    repository = create_test_repository(tmp_path)

    embeddings = FakeEmbeddings(size=32)

    vector_store_service = VectorStoreService(
        embeddings=embeddings,
    )

    indexing_service = IndexingService(
        vector_store_service=vector_store_service,
    )

    service = RepositoryIndexingService(
        indexing_service=indexing_service,
    )

    vector_store = service.index_repository(repository)

    assert vector_store is not None
    assert vector_store_service.vectorstore is vector_store

    results = vector_store_service.similarity_search(
        "Hello MURPHY",
        k=2,
    )

    assert len(results) == 2


def test_build_rag_service_works_end_to_end(tmp_path):
    """Build a RAG service from a real indexed repository."""

    repository = create_test_repository(tmp_path)

    embeddings = FakeEmbeddings(size=32)

    vector_store_service = VectorStoreService(
        embeddings=embeddings,
    )

    indexing_service = IndexingService(
        vector_store_service=vector_store_service,
    )

    service = RepositoryIndexingService(
        indexing_service=indexing_service,
    )

    # Build the real repository index first.
    service.index_repository(repository)

    # Use a fake LLM so this test remains offline.
    fake_llm = FakeMessagesListChatModel(
        responses=[AIMessage(content="The repository contains a Python application.")]
    )

    rag_service = RAGService(
        vector_store=vector_store_service,
        llm=fake_llm,
    )

    result = rag_service.invoke("What does this repository contain?")

    assert result.answer == ("The repository contains a Python application.")

    assert len(result.documents) > 0


def test_parse_file_falls_back_to_generic_parser_on_python_syntax_error(tmp_path):
    repository = tmp_path / "broken_repo"
    repository.mkdir()
    broken_file = repository / "broken.py"
    broken_file.write_text("def broken_function() pass\n", encoding="utf-8")

    service = RepositoryIndexingService()

    parsed_file = service.parse_file(broken_file, repository)

    assert isinstance(parsed_file, ParsedFile)
    assert parsed_file.file_path == "broken.py"
    assert parsed_file.language == "python"
    assert parsed_file.content == "def broken_function() pass\n"
    assert parsed_file.functions == []
    assert parsed_file.classes == []


def test_build_and_load_rag_service_persistence(tmp_path):
    """Persisted FAISS index can be saved during build and reloaded cleanly."""
    repository = create_test_repository(tmp_path)
    persist_dir = tmp_path / "persisted_index"

    embeddings = FakeEmbeddings(size=32)
    fake_llm = FakeMessagesListChatModel(
        responses=[AIMessage(content="Reloaded answer from disk.")]
    )

    builder = RepositoryIndexingService(
        indexing_service=IndexingService(
            vector_store_service=VectorStoreService(embeddings=embeddings)
        ),
        llm=fake_llm,
    )
    builder.build_rag_service(repository, persist_dir=persist_dir)

    assert persist_dir.exists()
    assert (persist_dir / "index.faiss").exists()

    loader = RepositoryIndexingService(
        indexing_service=IndexingService(
            vector_store_service=VectorStoreService(embeddings=embeddings)
        ),
        llm=fake_llm,
    )
    loaded_rag = loader.load_rag_service(persist_dir)
    result = loaded_rag.invoke("Hello MURPHY")

    assert result.answer == "Reloaded answer from disk."
    assert len(result.documents) > 0


