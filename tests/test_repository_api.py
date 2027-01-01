from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from unittest.mock import MagicMock, patch
from app.services.rag_service import RAGResult
from app.services.repository_indexing_service import RepositoryIndexingService
from langchain_core.documents import Document
import pytest
from fastapi.testclient import TestClient

from main import app
from app.services.session_service import session_service


client = TestClient(app)


@pytest.fixture(autouse=True)
def cleanup_session():
    """Clean repository sessions after each API test."""
    yield
    session_service.clear()


@pytest.fixture
def mock_indexing_service():
    """Provide a fake repository indexing service."""
    with patch("app.api.repository.RepositoryIndexingService") as mock_class:
        mock_service = MagicMock()
        mock_service.build_rag_service.return_value = MagicMock()
        mock_class.return_value = mock_service
        yield mock_service


def create_test_zip() -> bytes:
    """Create an in-memory ZIP repository for testing."""

    buffer = BytesIO()

    with ZipFile(buffer, "w") as zip_file:
        zip_file.writestr(
            "main.py",
            "def hello():\n    return 'Hello MURPHY'\n",
        )
        zip_file.writestr(
            "README.md",
            "# MURPHY\n",
        )

    buffer.seek(0)
    return buffer.read()


def test_upload_requires_file_or_repository_path():
    """Upload should reject requests without a file or path."""

    response = client.post("/api/repo/upload")

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Either a file or a repository path must be provided."
    )


def test_upload_rejects_invalid_repository_path(tmp_path):
    """Upload should reject a repository path that does not exist."""

    missing_path = tmp_path / "does_not_exist"

    response = client.post(
        "/api/repo/upload",
        data={"repository_path": str(missing_path)},
    )

    assert response.status_code == 400
    assert "does not exist" in response.json()["detail"]


def test_upload_rejects_repository_file(tmp_path):
    """Upload should reject a path that points to a file."""

    file_path = tmp_path / "not_a_repository.txt"
    file_path.write_text("not a repository")

    response = client.post(
        "/api/repo/upload",
        data={"repository_path": str(file_path)},
    )

    assert response.status_code == 400
    assert "not a directory" in response.json()["detail"]


def test_upload_local_repository(tmp_path, mock_indexing_service):
    """Upload should accept a valid local repository path."""

    (tmp_path / "main.py").write_text(
        "print('Hello MURPHY')",
        encoding="utf-8",
    )

    response = client.post(
        "/api/repo/upload",
        data={"repository_path": str(tmp_path)},
    )

    assert response.status_code == 201

    data = response.json()

    assert data["status"] == "success"
    assert data["source"] == "local_path"
    assert data["repository_path"] == str(tmp_path.resolve())
    assert data["file_count"] == 1
    assert len(data["files"]) == 1
    assert data["files"][0]["filename"] == "main.py"
    assert data["message"] == "Repository loaded successfully."


def test_upload_zip_repository(mock_indexing_service):
    """Upload should accept a valid ZIP repository."""

    zip_bytes = create_test_zip()

    response = client.post(
        "/api/repo/upload",
        files={
            "file": (
                "repository.zip",
                zip_bytes,
                "application/zip",
            )
        },
    )

    assert response.status_code == 201

    data = response.json()

    assert data["status"] == "success"
    assert data["source"] == "zip_file"
    assert data["filename"] == "repository.zip"
    assert data["file_count"] == 2
    assert data["message"] == "Repository loaded successfully."

    assert len(data["files"]) == 2

    filenames = {item["filename"] for item in data["files"]}

    assert "main.py" in filenames
    assert "README.md" in filenames


def test_upload_rejects_non_zip_file():
    """Upload should reject files that are not ZIP archives."""

    response = client.post(
        "/api/repo/upload",
        files={
            "file": (
                "repository.txt",
                b"not a zip",
                "text/plain",
            )
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "File must be a zip file."


def test_upload_local_repository_creates_session(tmp_path, mock_indexing_service):
    """A local repository upload should create an active session."""

    response = client.post(
        "/api/repo/upload",
        data={"repository_path": str(tmp_path)},
    )

    assert response.status_code == 201

    data = response.json()

    session_id = data["session_id"]

    session = session_service.get_session(session_id)

    assert session is not None
    assert session.session_id == session_id
    assert session.repository_path == tmp_path.resolve()
    assert session.source == "local_path"
    assert session.rag_service is not None

    mock_indexing_service.build_rag_service.assert_called_once()
    call_args = mock_indexing_service.build_rag_service.call_args
    assert call_args.args[0] == tmp_path.resolve()
    from app.core.config import get_settings
    if get_settings().persist_sessions:
        assert "persist_dir" in call_args.kwargs
    else:
        assert "persist_dir" not in call_args.kwargs


def test_upload_zip_repository_keeps_workspace_alive(mock_indexing_service):
    """A ZIP repository should remain available after the upload request."""

    zip_bytes = create_test_zip()

    response = client.post(
        "/api/repo/upload",
        files={
            "file": (
                "repository.zip",
                zip_bytes,
                "application/zip",
            )
        },
    )
    assert response.status_code == 201

    data = response.json()

    session_id = data["session_id"]
    session = session_service.get_session(session_id)

    assert session is not None
    assert session.source == "zip_file"
    assert session.rag_service is not None
    assert session.repository_path.exists()
    assert session.repository_path.is_dir()
    assert (session.repository_path / "main.py").exists()
    assert session.rag_service is not None

    mock_indexing_service.build_rag_service.assert_called_once()
    call_args = mock_indexing_service.build_rag_service.call_args
    assert call_args.args[0] == session.repository_path
    from app.core.config import get_settings
    if get_settings().persist_sessions:
        assert "persist_dir" in call_args.kwargs
    else:
        assert "persist_dir" not in call_args.kwargs


def test_upload_then_query_uses_created_session():
    """A repository upload should create a session usable by query."""

    with patch("app.api.repository.RepositoryIndexingService") as mock_class:
        mock_indexing_service = MagicMock()

        rag_service = MagicMock()

        rag_service.invoke.return_value = RAGResult(
            answer="The repository contains a Python application.",
            documents=[
                Document(
                    page_content="print('Hello MURPHY')",
                    metadata={
                        "source": "main.py",
                        "start_line": 1,
                        "end_line": 1,
                    },
                )
            ],
        )

        mock_indexing_service.build_rag_service.return_value = rag_service
        mock_class.return_value = mock_indexing_service

        repository = Path(".").resolve()

        upload_response = client.post(
            "/api/repo/upload",
            data={
                "repository_path": str(repository),
            },
        )

    assert upload_response.status_code == 201

    session_id = upload_response.json()["session_id"]

    session = session_service.get_session(session_id)

    assert session is not None
    assert session.rag_service is rag_service

    query_response = client.post(
        f"/api/query?session_id={session_id}",
        json={"question": "What does this repository contain?"},
    )

    assert query_response.status_code == 200

    data = query_response.json()

    assert data["answer"] == ("The repository contains a Python application.")

    assert data["sources"] == [
        {
            "source": "main.py",
            "start_line": 1,
            "end_line": 1,
        }
    ]

    rag_service.invoke.assert_called_once_with("What does this repository contain?")


def test_upload_rejects_both_file_and_repository_path(tmp_path):
    """Upload should reject requests that supply both a ZIP and local path."""
    zip_bytes = create_test_zip()

    response = client.post(
        "/api/repo/upload",
        data={"repository_path": str(tmp_path)},
        files={"file": ("repository.zip", zip_bytes, "application/zip")},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Provide either a file or a repository path, not both."
    )
    assert session_service.list_sessions() == []


def test_upload_zip_rejects_oversized_file(monkeypatch):
    """Upload should return 413 when a ZIP exceeds max_upload_size_mb."""
    from types import SimpleNamespace

    monkeypatch.setattr(
        "app.api.repository.get_settings",
        lambda: SimpleNamespace(max_upload_size_mb=0),
    )

    zip_bytes = create_test_zip()

    response = client.post(
        "/api/repo/upload",
        files={"file": ("repository.zip", zip_bytes, "application/zip")},
    )

    assert response.status_code == 413
    assert "exceeds maximum allowed size" in response.json()["detail"]
    assert session_service.list_sessions() == []


def test_upload_local_failure_does_not_leave_dangling_session(tmp_path):
    """Failed local repository indexing must not register a session."""
    with patch("app.api.repository.RepositoryIndexingService") as mock_class:
        mock_service = MagicMock()
        mock_service.build_rag_service.side_effect = RuntimeError("index boom")
        mock_class.return_value = mock_service

        with pytest.raises(RuntimeError, match="index boom"):
            client.post(
                "/api/repo/upload",
                data={"repository_path": str(tmp_path)},
            )

    assert session_service.list_sessions() == []


def test_upload_zip_failure_does_not_leave_dangling_session():
    """Failed ZIP repository indexing must not register a session or leak workspace."""
    captured_paths: list[Path] = []

    def fail_build(repo_path: Path, **_kwargs):
        captured_paths.append(repo_path)
        raise RuntimeError("zip index boom")

    with patch("app.api.repository.RepositoryIndexingService") as mock_class:
        mock_service = MagicMock()
        mock_service.build_rag_service.side_effect = fail_build
        mock_class.return_value = mock_service

        zip_bytes = create_test_zip()
        with pytest.raises(RuntimeError, match="zip index boom"):
            client.post(
                "/api/repo/upload",
                files={"file": ("repository.zip", zip_bytes, "application/zip")},
            )

    assert session_service.list_sessions() == []
    assert len(captured_paths) == 1
    assert not captured_paths[0].exists()


def test_upload_empty_zip_reports_indexing_error_not_extraction_error():
    """Indexing ValueError should return 400 without misleading extraction prefix."""
    with patch("app.api.repository.RepositoryIndexingService") as mock_class:
        mock_service = MagicMock()
        mock_service.build_rag_service.side_effect = ValueError(
            "No supported files found in repository."
        )
        mock_class.return_value = mock_service

        zip_bytes = create_test_zip()
        response = client.post(
            "/api/repo/upload",
            files={"file": ("repository.zip", zip_bytes, "application/zip")},
        )

    assert response.status_code == 400
    assert response.json()["detail"] == "No supported files found in repository."
    assert session_service.list_sessions() == []


def test_load_demo_repo_creates_and_reuses_session(mock_indexing_service):
    """POST /api/repo/demo should index MURPHY once and reuse the ready session."""
    first = client.post("/api/repo/demo")
    assert first.status_code == 201
    first_data = first.json()
    assert first_data["source"] == "demo"
    assert first_data["file_count"] > 0

    second = client.post("/api/repo/demo")
    assert second.status_code == 201
    assert second.json()["session_id"] == first_data["session_id"]
    mock_indexing_service.build_rag_service.assert_called_once()


def test_upload_rejects_invalid_github_url():
    """Only valid public https://github.com/<owner>/<repo> URLs are allowed."""
    response = client.post(
        "/api/repo/upload",
        data={"github_url": "file:///etc/passwd"},
    )
    assert response.status_code == 400
    assert "github.com" in response.json()["detail"]
    assert session_service.list_sessions() == []


def test_upload_github_url_clones_and_creates_session(mock_indexing_service):
    """Valid GitHub URL should shallow-clone into a managed temp workspace."""
    def fake_clone(cmd, **_kwargs):
        target = Path(cmd[-1])
        target.mkdir(parents=True, exist_ok=True)
        (target / "app.py").write_text("print('hi')\n", encoding="utf-8")
        result = MagicMock()
        result.returncode = 0
        result.stderr = ""
        result.stdout = ""
        return result

    with patch("app.api.repository.subprocess.run", side_effect=fake_clone) as mock_run:
        response = client.post(
            "/api/repo/upload",
            data={"github_url": "https://github.com/10-TUX/MURPHY"},
        )

    assert response.status_code == 201
    data = response.json()
    assert data["source"] == "github_url"
    assert data["file_count"] == 1
    assert data["filename"] == "MURPHY"
    assert session_service.get_session(data["session_id"]) is not None
    assert mock_run.call_args.args[0][:6] == [
        "git",
        "-c",
        "core.symlinks=false",
        "clone",
        "--depth",
        "1",
    ]




