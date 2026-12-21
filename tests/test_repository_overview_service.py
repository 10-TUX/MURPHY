from pathlib import Path

from app.services.repository_overview_service import build_repository_overview


def test_build_repository_overview_includes_tree_edges_and_entrypoints(tmp_path: Path):
    repo = tmp_path / "mini_app"
    repo.mkdir()
    (repo / "README.md").write_text(
        "# Mini App\nDemonstrates overview generation.\n",
        encoding="utf-8",
    )
    (repo / "main.py").write_text(
        "from helper import run\n\ndef main():\n    return run()\n",
        encoding="utf-8",
    )
    (repo / "helper.py").write_text(
        "def run():\n    return 'ok'\n",
        encoding="utf-8",
    )

    overview, entrypoints = build_repository_overview(repo)

    assert "Repository: mini_app" in overview
    assert "Supported files: 3" in overview
    assert "- README.md" in overview
    assert "- main.py" in overview
    assert "- helper.py" in overview
    assert "Architecture layers & key modules:" in overview
    assert "main.py -> helper.py" in overview

    sources = [doc.metadata["source"] for doc in entrypoints]
    assert sources[:2] == ["README.md", "main.py"]
    assert entrypoints[0].metadata["start_line"] == 1
    assert entrypoints[0].metadata["end_line"] == 2


def test_build_repository_overview_handles_missing_or_empty_dir(tmp_path: Path):
    missing_text, missing_docs = build_repository_overview(tmp_path / "nope")
    assert missing_text == ""
    assert missing_docs == []

    empty = tmp_path / "empty"
    empty.mkdir()
    empty_text, empty_docs = build_repository_overview(empty)
    assert empty_text == ""
    assert empty_docs == []
