from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from main import app
from app.services.session_service import session_service


client = TestClient(app)


@pytest.fixture(autouse=True)
def cleanup_sessions():
    yield
    session_service.clear()


def test_list_sessions_empty():
    response = client.get("/api/sessions")
    assert response.status_code == 200
    assert response.json() == {"sessions": []}


def test_list_sessions_returns_summaries(tmp_path):
    session_service.create_session(
        session_id="s-ready",
        repository_path=tmp_path,
        source="local_path",
    )
    session_service.set_rag_service("s-ready", MagicMock())
    session_service.create_session(
        session_id="s-pending",
        repository_path=tmp_path,
        source="zip_file",
    )

    response = client.get("/api/sessions")
    assert response.status_code == 200

    sessions = response.json()["sessions"]
    assert len(sessions) == 2
    by_id = {item["session_id"]: item for item in sessions}

    assert by_id["s-ready"]["ready"] is True
    assert by_id["s-ready"]["source"] == "local_path"
    assert by_id["s-ready"]["repository_name"] == tmp_path.name

    assert by_id["s-pending"]["ready"] is False
    assert by_id["s-pending"]["source"] == "zip_file"


def test_delete_session_removes_session_and_cleans_workspace():
    workspace = TemporaryDirectory(prefix="murphy_del_")
    workspace_path = Path(workspace.name)

    session_service.create_session(
        session_id="s-zip",
        repository_path=workspace_path,
        source="zip_file",
        workspace=workspace,
    )

    response = client.delete("/api/session?session_id=s-zip")
    assert response.status_code == 200
    assert response.json()["status"] == "deleted"
    assert response.json()["session_id"] == "s-zip"
    assert session_service.get_session("s-zip") is None
    assert not workspace_path.exists()


def test_delete_missing_session_returns_404():
    response = client.delete("/api/session?session_id=does-not-exist")
    assert response.status_code == 404
    assert response.json()["detail"] == "Session not found."
