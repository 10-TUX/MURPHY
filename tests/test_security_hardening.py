"""Security & privacy hardening regression tests."""

from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from fastapi.testclient import TestClient
from langchain_core.documents import Document
from langchain_core.embeddings import FakeEmbeddings
import pytest

from main import app
from app.services.prompt_service import PromptService
from app.services.repository_service import discover_files, extract_repository
from app.services.session_service import session_service
from app.services.vector_store_service import VectorStoreService


client = TestClient(app)


def test_zip_extraction_enforces_uncompressed_size_cap(tmp_path: Path):
    zip_path = tmp_path / "bomb.zip"
    with ZipFile(zip_path, "w") as zf:
        zf.writestr("big.txt", "A" * 2048)

    with pytest.raises(ValueError, match="maximum uncompressed size"):
        extract_repository(zip_path, tmp_path / "out", max_extracted_bytes=512)


def test_zip_extraction_enforces_entry_count_cap(tmp_path: Path):
    zip_path = tmp_path / "many.zip"
    with ZipFile(zip_path, "w") as zf:
        for i in range(5):
            zf.writestr(f"file_{i}.py", "x = 1\n")

    with pytest.raises(ValueError, match="too many entries"):
        extract_repository(zip_path, tmp_path / "out", max_entries=3)


def test_discover_files_and_file_api_block_secret_files(tmp_path: Path):
    (tmp_path / "app.py").write_text("print('ok')\n", encoding="utf-8")
    for secret in (
        "credentials.json",
        "service-account.json",
        "firebase-adminsdk-prod.json",
        "config.local.json",
        "secrets.yaml",
        ".env.production",
        "private.key",
    ):
        (tmp_path / secret).write_text("SECRET_VALUE=123\n", encoding="utf-8")

    found = {p.name for p in discover_files(tmp_path)}
    assert found == {"app.py"}

    session_service.create_session("sec-files", tmp_path, "local_path")
    try:
        res = client.get("/api/file?session_id=sec-files&path=credentials.json")
        assert res.status_code == 403
        ok = client.get("/api/file?session_id=sec-files&path=app.py")
        assert ok.status_code == 200
    finally:
        session_service.clear()


@pytest.mark.parametrize(
    "bad_url",
    [
        "https://github.com/owner/..",
        "https://github.com/../repo",
        "https://github.com/owner/foo..bar",
        "https://evil.com/owner/repo",
    ],
)
def test_github_url_rejects_traversal_and_non_github_hosts(bad_url: str):
    res = client.post("/api/repo/upload", data={"github_url": bad_url})
    assert res.status_code == 400


def test_local_path_disabled_when_setting_is_false(tmp_path: Path):
    fake_settings = type(
        "FakeSettings",
        (),
        {
            "persist_sessions": False,
            "allow_local_paths": False,
            "max_upload_size_mb": 10,
            "max_extracted_size_mb": 50,
            "max_zip_entries": 100,
            "upload_dir": str(tmp_path),
            "vectorstore_path": str(tmp_path),
        },
    )()
    with patch("app.api.repository.get_settings", return_value=fake_settings):
        res = client.post("/api/repo/upload", data={"repository_path": str(tmp_path)})
    assert res.status_code == 403
    assert "disabled" in res.json()["detail"].lower()


def test_api_responses_include_security_headers():
    res = client.get("/")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "no-referrer"


def test_vector_store_load_rejects_missing_or_tampered_checksums(tmp_path: Path):
    store = VectorStoreService(embeddings=FakeEmbeddings(size=8))
    store.create([Document(page_content="def hello(): pass", metadata={"source": "a.py"})])
    vs_dir = tmp_path / "vs"
    store.save(vs_dir)

    # Clean load succeeds
    loaded = VectorStoreService(embeddings=FakeEmbeddings(size=8))
    loaded.load(vs_dir)

    # Tampering with index.pkl must be rejected BEFORE deserialization
    pkl_path = vs_dir / "index.pkl"
    pkl_path.write_bytes(pkl_path.read_bytes() + b"tampered")
    with pytest.raises(ValueError, match="integrity check failed"):
        VectorStoreService(embeddings=FakeEmbeddings(size=8)).load(vs_dir)

    # Missing manifest must also be rejected
    (vs_dir / "checksums.json").unlink()
    with pytest.raises(ValueError, match="integrity manifest missing"):
        VectorStoreService(embeddings=FakeEmbeddings(size=8)).load(vs_dir)


def test_rag_prompt_fences_repository_context_as_untrusted():
    prompt = PromptService.get_rag_prompt()
    rendered = prompt.format_messages(context="sample code", question="what does this do?")
    system_text = rendered[0].content
    assert "<repository_context>" in system_text
    assert "</repository_context>" in system_text
    assert "untrusted data" in system_text.lower()
