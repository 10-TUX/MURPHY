from pathlib import Path
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from langchain_core.documents import Document
from langchain_core.messages import AIMessage

from main import app
from app.services.hybrid_retriever import (
    BM25CodeIndex,
    reciprocal_rank_fusion,
    tokenize_code,
)
from app.services.session_service import session_service


client = TestClient(app)


def test_tokenize_code_splits_camel_and_snake_case():
    tokens = tokenize_code("SessionService get_session_by_id MAX_FILE_SIZE")
    assert "sessionservice" in tokens
    assert "session" in tokens
    assert "service" in tokens
    assert "max_file_size" in tokens
    assert "size" in tokens


def test_bm25_and_rrf_prioritize_exact_identifier_match():
    d1 = Document(
        page_content="def handle_auth_token(): return True",
        metadata={"source": "app/auth.py", "start_line": 1, "end_line": 1},
    )
    d2 = Document(
        page_content="def render_home_page(): return None",
        metadata={"source": "frontend/Home.tsx", "start_line": 1, "end_line": 1},
    )
    d3 = Document(
        page_content="def calc_total(): return 0",
        metadata={"source": "app/cart.py", "start_line": 1, "end_line": 1},
    )

    bm25 = BM25CodeIndex([d1, d2, d3])
    sparse = bm25.search("handle_auth_token", k=2)
    assert sparse[0].metadata["source"] == "app/auth.py"

    fused = reciprocal_rank_fusion([d2, d1], sparse, k=2)
    assert fused[0].metadata["source"] == "app/auth.py"
    assert len(fused) == 2


def test_pr_review_api_with_pasted_diff_and_test_check(tmp_path: Path):
    (tmp_path / "app").mkdir()
    (tmp_path / "tests").mkdir()
    (tmp_path / "app" / "auth.py").write_text("def verify(): pass\n", encoding="utf-8")
    (tmp_path / "app" / "billing.py").write_text("def charge(): pass\n", encoding="utf-8")
    (tmp_path / "tests" / "test_auth.py").write_text("def test_verify(): pass\n", encoding="utf-8")

    fake_rag = MagicMock()
    fake_rag.repository_overview = "Repository: demo"
    fake_rag.llm.invoke.return_value = AIMessage(
        content="## Summary\nUpdates auth and billing logic."
    )

    session_service.create_session("pr-1", tmp_path, "local_path")
    session_service.set_rag_service("pr-1", fake_rag)
    try:
        empty = client.post("/api/pr-review?session_id=pr-1", json={})
        assert empty.status_code == 400

        diff = (
            "diff --git a/app/auth.py b/app/auth.py\n"
            "+++ b/app/auth.py\n"
            "+def verify(): return True\n"
            "diff --git a/app/billing.py b/app/billing.py\n"
            "+++ b/app/billing.py\n"
            "+def charge(): return 1\n"
        )
        res = client.post("/api/pr-review?session_id=pr-1", json={"diff_text": diff})
    finally:
        session_service.clear()

    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "pasted_diff"
    assert data["changed_files"] == ["app/auth.py", "app/billing.py"]
    assert any("billing.py" in w and "no matching test" in w for w in data["missing_tests"])
    assert any("auth.py" in w and "existing test" in w for w in data["missing_tests"])
