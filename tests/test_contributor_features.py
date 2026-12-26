from pathlib import Path
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from langchain_core.documents import Document
from langchain_core.messages import AIMessage

from main import app
from app.services.onboarding_service import OnboardingService
from app.services.session_service import session_service


client = TestClient(app)


def create_oss_repo(tmp_path: Path) -> Path:
    (tmp_path / ".github" / "workflows").mkdir(parents=True)
    (tmp_path / "tests").mkdir()
    (tmp_path / "app").mkdir()

    (tmp_path / "README.md").write_text(
        "# CoolOSS\n\nA fast open-source helper tool for developers.\n\n"
        "```bash\npip install -r requirements.txt\npytest -q\n```\n",
        encoding="utf-8",
    )
    (tmp_path / "CONTRIBUTING.md").write_text(
        "# Contributing\n- Always run pytest before opening a pull request.\n"
        "- Create a feature branch for each issue.\n",
        encoding="utf-8",
    )
    (tmp_path / "requirements.txt").write_text(
        "fastapi\npytest\n",
        encoding="utf-8",
    )
    (tmp_path / "main.py").write_text("from fastapi import FastAPI\n", encoding="utf-8")
    (tmp_path / "app" / "auth.py").write_text("def verify_token(): pass\n", encoding="utf-8")
    (tmp_path / "tests" / "test_auth.py").write_text("def test_verify(): pass\n", encoding="utf-8")
    (tmp_path / ".github" / "workflows" / "ci.yml").write_text(
        "name: CI\njobs:\n  test:\n    steps:\n      - run: ruff check .\n",
        encoding="utf-8",
    )
    return tmp_path


def test_onboarding_service_and_api(tmp_path: Path):
    repo = create_oss_repo(tmp_path)
    pack = OnboardingService().build_pack(repo, session_id="ob-1")

    assert pack.repository_name == tmp_path.name
    assert "Python" in pack.tech_stack
    assert "FastAPI" in pack.tech_stack
    assert "pytest" in pack.tech_stack
    assert "ci.yml" in pack.ci_workflows
    assert any("pytest" in c.command for c in pack.commands)
    assert any("ruff check" in c.command for c in pack.commands)
    assert any(s.path == "README.md" for s in pack.starter_files)
    assert len(pack.contributing_notes) >= 1

    missing = client.get("/api/onboarding?session_id=nope")
    assert missing.status_code == 404

    session_service.create_session("ob-api", repo, "local_path")
    try:
        res = client.get("/api/onboarding?session_id=ob-api")
    finally:
        session_service.clear()

    assert res.status_code == 200
    assert res.json()["repository_name"] == tmp_path.name


def test_issue_plan_api_with_pasted_issue_and_related_tests(tmp_path: Path):
    repo = create_oss_repo(tmp_path)

    fake_rag = MagicMock()
    fake_rag.retrieve.return_value = [
        Document(
            page_content="def verify_token(): pass",
            metadata={"source": "app/auth.py", "start_line": 1, "end_line": 1},
        )
    ]
    fake_rag. _build_context.return_value = "[app/auth.py:1-1]\ndef verify_token(): pass"
    fake_rag.llm.invoke.return_value = AIMessage(
        content="## Issue Summary\nFix token validation.\n## Step-by-Step Fix Plan\n1. Update app/auth.py."
    )

    missing = client.post("/api/issue-plan?session_id=nope", json={"issue_text": "bug"})
    assert missing.status_code == 404

    session_service.create_session("ip-1", repo, "local_path")
    session_service.set_rag_service("ip-1", fake_rag)
    try:
        empty = client.post("/api/issue-plan?session_id=ip-1", json={})
        assert empty.status_code == 400

        res = client.post(
            "/api/issue-plan?session_id=ip-1",
            json={"issue_text": "Token validation fails on expired tokens"},
        )
    finally:
        session_service.clear()

    assert res.status_code == 200
    data = res.json()
    assert data["issue_source"] == "pasted_issue"
    assert "Fix token validation" in data["plan_markdown"]
    assert data["candidate_files"][0]["source"] == "app/auth.py"
    assert "tests/test_auth.py" in data["related_tests"]
