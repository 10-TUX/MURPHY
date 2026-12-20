from pathlib import Path

from fastapi.testclient import TestClient

from main import app
from app.services.session_service import session_service


client = TestClient(app)


def create_test_repository(tmp_path: Path) -> Path:
    """Create a small repository for testing."""

    repository = tmp_path / "test_repo"
    repository.mkdir()

    (repository / "main.py").write_text(
        "print('hello')\n",
        encoding="utf-8",
    )

    (repository / "README.md").write_text(
        "# Test Repository\n",
        encoding="utf-8",
    )

    return repository


def teardown_sessions():
    """Clean up test sessions."""

    session_service.clear()


def test_files_requires_valid_session():
    response = client.get("/api/files?session_id=missing-session")

    assert response.status_code == 404
    assert response.json()["detail"] == "Session not found."


def test_files_returns_repository_files(tmp_path):
    repository = create_test_repository(tmp_path)

    session_service.create_session(
        session_id="test-session",
        repository_path=repository,
        source="local_path",
    )

    response = client.get("/api/files?session_id=test-session")

    assert response.status_code == 200

    data = response.json()

    assert "files" in data
    assert len(data["files"]) == 2

    filenames = {file["filename"] for file in data["files"]}

    assert filenames == {
        "main.py",
        "README.md",
    }

    teardown_sessions()


def test_file_content_returns_source_and_metadata(tmp_path):
    repository = create_test_repository(tmp_path)
    session_service.create_session(
        session_id="file-session",
        repository_path=repository,
        source="local_path",
    )
    try:
        response = client.get("/api/file?session_id=file-session&path=main.py")
    finally:
        teardown_sessions()

    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "main.py"
    assert data["filename"] == "main.py"
    assert data["language"] == "python"
    assert data["line_count"] == 2
    assert "print('hello')" in data["content"]


def test_file_content_blocks_path_traversal(tmp_path):
    repository = create_test_repository(tmp_path)
    session_service.create_session(
        session_id="safe-session",
        repository_path=repository,
        source="local_path",
    )
    try:
        response = client.get(
            "/api/file?session_id=safe-session&path=../../secret.txt"
        )
    finally:
        teardown_sessions()

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid file path."


def test_file_content_missing_file_returns_404(tmp_path):
    repository = create_test_repository(tmp_path)
    session_service.create_session(
        session_id="missing-file-session",
        repository_path=repository,
        source="local_path",
    )
    try:
        response = client.get(
            "/api/file?session_id=missing-file-session&path=nope.py"
        )
    finally:
        teardown_sessions()

    assert response.status_code == 404

