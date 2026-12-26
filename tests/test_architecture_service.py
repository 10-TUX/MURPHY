from pathlib import Path

from fastapi.testclient import TestClient

from main import app
from app.services.architecture_service import ArchitectureService
from app.services.session_service import session_service


client = TestClient(app)


def create_sample_repo(tmp_path: Path) -> Path:
    (tmp_path / "app" / "api").mkdir(parents=True)
    (tmp_path / "app" / "services").mkdir(parents=True)
    (tmp_path / "app" / "models").mkdir(parents=True)
    (tmp_path / "tests").mkdir(parents=True)

    (tmp_path / "main.py").write_text(
        '"""Sample FastAPI app."""\n'
        "from fastapi import FastAPI\n"
        "from app.api.items import router\n"
        "app = FastAPI()\n"
        "app.include_router(router)\n",
        encoding="utf-8",
    )
    (tmp_path / "app" / "api" / "items.py").write_text(
        '"""Item routes."""\n'
        "from app.services.item_service import ItemService\n"
        "from app.models.item import Item\n"
        "def list_items() -> list[Item]:\n"
        "    return ItemService().all()\n",
        encoding="utf-8",
    )
    (tmp_path / "app" / "services" / "item_service.py").write_text(
        "from app.models.item import Item\n"
        "class ItemService:\n"
        "    def all(self) -> list[Item]:\n"
        "        return []\n",
        encoding="utf-8",
    )
    (tmp_path / "app" / "models" / "item.py").write_text(
        "class Item:\n"
        "    name: str\n",
        encoding="utf-8",
    )
    (tmp_path / "tests" / "test_items.py").write_text(
        "from app.api.items import list_items\n"
        "def test_items():\n"
        "    assert list_items() == []\n",
        encoding="utf-8",
    )
    return tmp_path


def test_architecture_service_builds_groups_nodes_and_edges(tmp_path):
    repo = create_sample_repo(tmp_path)
    service = ArchitectureService()

    diagram = service.build_diagram(repo, session_id="s-1", include_tests=False)

    node_ids = {node.id for node in diagram.nodes}
    assert "main.py" in node_ids
    assert "app/api/items.py" in node_ids
    assert "app/services/item_service.py" in node_ids
    assert "app/models/item.py" in node_ids
    assert "tests/test_items.py" not in node_ids
    assert "__ext_http_client__" in node_ids

    edge_pairs = {(e.source, e.target) for e in diagram.edges}
    assert ("__ext_http_client__", "main.py") in edge_pairs
    assert ("main.py", "app/api/items.py") in edge_pairs
    assert ("app/api/items.py", "app/services/item_service.py") in edge_pairs
    assert ("app/api/items.py", "app/models/item.py") in edge_pairs
    assert ("app/services/item_service.py", "app/models/item.py") in edge_pairs

    group_ids = [g.id for g in diagram.groups]
    assert "EXTERNAL" in group_ids
    assert "API_SESSIONS" in group_ids
    assert "PARSING_INDEXING" in group_ids
    assert "CONFIG_MODELS" in group_ids


def test_architecture_service_includes_tests_and_truncates(tmp_path):
    repo = create_sample_repo(tmp_path)
    service = ArchitectureService()

    with_tests = service.build_diagram(repo, session_id="s-2", include_tests=True)
    assert any(n.group == "TESTS" for n in with_tests.nodes)

    truncated = service.build_diagram(repo, session_id="s-2", include_tests=True, max_nodes=2)
    assert truncated.truncated is True
    module_nodes = [n for n in truncated.nodes if n.kind == "module"]
    assert len(module_nodes) == 2


def test_architecture_api_endpoint_and_404(tmp_path):
    missing = client.get("/api/architecture?session_id=nope")
    assert missing.status_code == 404

    repo = create_sample_repo(tmp_path)
    session_service.create_session(
        session_id="arch-session",
        repository_path=repo,
        source="local_path",
    )
    try:
        response = client.get("/api/architecture?session_id=arch-session")
    finally:
        session_service.clear()

    assert response.status_code == 200
    data = response.json()
    assert data["session_id"] == "arch-session"
    assert data["included_nodes"] >= 5
    assert len(data["edges"]) >= 4


def test_architecture_service_resolves_js_ts_imports(tmp_path):
    (tmp_path / "frontend" / "src" / "pages").mkdir(parents=True)
    (tmp_path / "frontend" / "src" / "components").mkdir(parents=True)
    (tmp_path / "frontend" / "src" / "pages" / "Home.tsx").write_text(
        'import Hero from "../components/Hero";\nexport function Home() { return <Hero />; }\n',
        encoding="utf-8",
    )
    (tmp_path / "frontend" / "src" / "components" / "Hero.tsx").write_text(
        "export default function Hero() { return <div />; }\n",
        encoding="utf-8",
    )

    diagram = ArchitectureService().build_diagram(tmp_path, session_id="js-1")
    pairs = {(e.source, e.target) for e in diagram.edges}
    assert (
        "frontend/src/pages/Home.tsx",
        "frontend/src/components/Hero.tsx",
    ) in pairs


def test_architecture_service_resolves_cpp_includes_and_groups(tmp_path):
    (tmp_path / "include").mkdir()
    (tmp_path / "src").mkdir()
    (tmp_path / "examples").mkdir()

    (tmp_path / "main.cpp").write_text(
        '#include "include/AppRoutes.hpp"\n'
        '#include "include/Database.hpp"\n'
        "int main() { return 0; }\n",
        encoding="utf-8",
    )
    (tmp_path / "include" / "AppRoutes.hpp").write_text(
        "class AppRoutes {};\n",
        encoding="utf-8",
    )
    (tmp_path / "include" / "Database.hpp").write_text(
        "class Database {};\n",
        encoding="utf-8",
    )
    (tmp_path / "src" / "Database.cpp").write_text(
        '#include "Database.hpp"\nvoid connect() {}\n',
        encoding="utf-8",
    )
    (tmp_path / "examples" / "auth_example.cpp").write_text(
        "int main() { return 0; }\n",
        encoding="utf-8",
    )

    diagram = ArchitectureService().build_diagram(tmp_path, session_id="cpp-1", include_tests=False)
    node_map = {n.id: n for n in diagram.nodes}
    assert node_map["main.cpp"].label == "Main Entrypoint"
    assert node_map["include/AppRoutes.hpp"].label == "App Routes"
    assert node_map["include/Database.hpp"].group == "CONFIG_MODELS"
    assert "examples/auth_example.cpp" not in node_map

    pairs = {(e.source, e.target) for e in diagram.edges}
    assert ("main.cpp", "include/AppRoutes.hpp") in pairs
    assert ("main.cpp", "include/Database.hpp") in pairs
    assert ("src/Database.cpp", "include/Database.hpp") in pairs


def test_architecture_service_resolves_go_rust_and_java_imports(tmp_path):
    (tmp_path / "cmd").mkdir()
    (tmp_path / "pkg" / "store").mkdir(parents=True)
    (tmp_path / "cmd" / "main.go").write_text(
        'package main\nimport "example.com/app/pkg/store"\nfunc main() {}\n',
        encoding="utf-8",
    )
    (tmp_path / "pkg" / "store" / "db.go").write_text(
        "package store\ntype Store struct{}\nfunc Open() {}\n",
        encoding="utf-8",
    )

    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.rs").write_text(
        "mod engine;\nuse crate::engine::run;\nfn main() { run(); }\n",
        encoding="utf-8",
    )
    (tmp_path / "src" / "engine.rs").write_text(
        "pub fn run() {}\n",
        encoding="utf-8",
    )

    (tmp_path / "com" / "acme").mkdir(parents=True)
    (tmp_path / "com" / "acme" / "App.java").write_text(
        "package com.acme;\nimport com.acme.Helper;\npublic class App { public void start() {} }\n",
        encoding="utf-8",
    )
    (tmp_path / "com" / "acme" / "Helper.java").write_text(
        "package com.acme;\npublic class Helper { public void help() {} }\n",
        encoding="utf-8",
    )

    diagram = ArchitectureService().build_diagram(tmp_path, session_id="poly-1")
    pairs = {(e.source, e.target) for e in diagram.edges}
    assert ("cmd/main.go", "pkg/store/db.go") in pairs
    assert ("src/main.rs", "src/engine.rs") in pairs
    assert ("com/acme/App.java", "com/acme/Helper.java") in pairs
