"""MURPHY - Architecture Diagram Service.

Statically analyzes a repository to produce a layered node-and-edge flow
diagram showing modules, logical groups, and internal dependencies.
No LLM calls are required.
"""

from __future__ import annotations

import ast
import re
from collections import Counter
from pathlib import Path

from app.models.api_models import (
    ArchitectureDiagramResponse,
    DiagramEdge,
    DiagramGroup,
    DiagramNode,
)
from app.services.repository_service import discover_files, read_file_content
from app.utils.language_detector import detect_language


GROUP_META: dict[str, tuple[str, str]] = {
    "EXTERNAL": ("EXTERNAL & ACTORS", "Clients, servers, and external runtimes"),
    "ENTRYPOINTS": ("ENTRYPOINTS", "Application bootstrap and top-level runners"),
    "API_ROUTING": ("API & ROUTING", "HTTP endpoints, routers, and controllers"),
    "SERVICES_CORE": ("SERVICES & CORE", "Business logic, RAG pipeline, and orchestration"),
    "MODELS_SCHEMAS": ("MODELS & SCHEMAS", "Data structures, Pydantic models, and types"),
    "UTILS_PARSERS": ("PARSERS & UTILS", "Language parsers, cleaners, and shared helpers"),
    "FRONTEND_UI": ("FRONTEND & UI", "Pages, components, and browser API clients"),
    "TESTS": ("TESTS", "Automated unit and integration test suites"),
    "OTHER": ("OTHER MODULES", "Supporting repository modules"),
}

GROUP_ORDER = [
    "EXTERNAL",
    "ENTRYPOINTS",
    "API_ROUTING",
    "SERVICES_CORE",
    "MODELS_SCHEMAS",
    "UTILS_PARSERS",
    "FRONTEND_UI",
    "OTHER",
    "TESTS",
]

JS_TS_EXTENSIONS = {".js", ".jsx", ".ts", ".tsx"}
CODE_EXTENSIONS = {".py", *JS_TS_EXTENSIONS, ".java", ".cpp", ".c", ".go", ".rs"}

_JS_IMPORT_RE = re.compile(
    r"""(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*)["']([^"']+)["']""",
)


def _normalize_rel(path: Path, repo_root: Path) -> str:
    return path.relative_to(repo_root).as_posix()


def _humanize_name(rel_path: str) -> str:
    p = Path(rel_path)
    stem = p.stem
    if stem == "__init__":
        parent = p.parent.name or "root"
        return f"{parent.replace('_', ' ').replace('-', ' ').title()} Package"
    # Split camelCase, snake_case, and kebab-case cleanly
    words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", stem)
    words = words.replace("_", " ").replace("-", " ")
    cleaned = " ".join(
        word.upper() if word.lower() in {"api", "rag", "llm", "ui", "db", "cli"} else word.capitalize()
        for word in words.split()
    )
    return cleaned or p.name


def _is_test_path(rel_path: str) -> bool:
    parts = [part.lower() for part in Path(rel_path).parts]
    name = Path(rel_path).name.lower()
    return (
        "tests" in parts
        or "test" in parts
        or "__tests__" in parts
        or name.startswith("test_")
        or ".test." in name
        or ".spec." in name
    )


def _classify_group(rel_path: str) -> str:
    p = Path(rel_path)
    parts = [part.lower() for part in p.parts]
    name = p.name.lower()

    if _is_test_path(rel_path):
        return "TESTS"
    if any(part in {"frontend", "components", "pages", "views", "ui"} for part in parts):
        if name in {"api.ts", "api.js"}:
            return "FRONTEND_UI"
        if "types" in parts:
            return "MODELS_SCHEMAS"
        return "FRONTEND_UI"
    if name in {"main.py", "app.py", "server.py", "index.ts", "index.tsx", "index.js", "main.tsx", "main.ts"}:
        return "ENTRYPOINTS"
    if any(part in {"api", "routes", "routers", "controllers", "endpoints"} for part in parts):
        return "API_ROUTING"
    if any(part in {"models", "schemas", "types", "entities"} for part in parts):
        return "MODELS_SCHEMAS"
    if any(part in {"parsers", "utils", "helpers", "lib", "common"} for part in parts):
        return "UTILS_PARSERS"
    if any(part in {"services", "core", "pipeline", "logic", "usecases"} for part in parts):
        return "SERVICES_CORE"
    return "OTHER"


def _infer_edge_label(source_group: str, target_group: str) -> str:
    if source_group == "EXTERNAL":
        return "sends request"
    if source_group == "ENTRYPOINTS" and target_group == "API_ROUTING":
        return "mounts router"
    if source_group == "ENTRYPOINTS" and target_group == "SERVICES_CORE":
        return "configures"
    if source_group == "API_ROUTING" and target_group == "SERVICES_CORE":
        return "calls service"
    if source_group == "API_ROUTING" and target_group == "MODELS_SCHEMAS":
        return "validates schema"
    if source_group == "SERVICES_CORE" and target_group == "SERVICES_CORE":
        return "delegates to"
    if source_group == "SERVICES_CORE" and target_group == "UTILS_PARSERS":
        return "uses helper"
    if source_group == "SERVICES_CORE" and target_group == "MODELS_SCHEMAS":
        return "maps model"
    if source_group == "UTILS_PARSERS" and target_group == "MODELS_SCHEMAS":
        return "produces"
    if source_group == "FRONTEND_UI" and target_group == "MODELS_SCHEMAS":
        return "types with"
    if source_group == "FRONTEND_UI" and target_group == "FRONTEND_UI":
        return "renders"
    if source_group == "TESTS":
        return "tests"
    return "imports"


def _extract_python_info(
    source_code: str,
    rel_path: str,
) -> tuple[str, list[str], list[str], list[str]]:
    """Return (summary, functions, classes, raw_import_modules)."""
    try:
        tree = ast.parse(source_code)
    except SyntaxError:
        return ("Python source module", [], [], [])

    docstring = ast.get_docstring(tree)
    summary = docstring.strip().splitlines()[0][:120] if docstring else ""

    functions: list[str] = []
    classes: list[str] = []
    imports: list[str] = []

    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            functions.append(node.name)
        elif isinstance(node, ast.ClassDef):
            classes.append(node.name)

    pkg_parts = list(Path(rel_path).with_suffix("").parts)
    if pkg_parts and pkg_parts[-1] == "__init__":
        pkg_parts = pkg_parts[:-1]
    else:
        pkg_parts = pkg_parts[:-1]

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(alias.name)
        elif isinstance(node, ast.ImportFrom):
            base = node.module or ""
            if node.level > 0:
                trim = node.level - 1
                prefix = pkg_parts[: max(0, len(pkg_parts) - trim)]
                module = ".".join([*prefix, *([base] if base else [])])
            else:
                module = base
            if module:
                imports.append(module)
                for alias in node.names:
                    if alias.name != "*":
                        imports.append(f"{module}.{alias.name}")

    if not summary:
        parts = []
        if classes:
            parts.append(f"{len(classes)} class{'es' if len(classes) != 1 else ''}")
        if functions:
            parts.append(f"{len(functions)} function{'s' if len(functions) != 1 else ''}")
        summary = " · ".join(parts) if parts else "Python module"

    return (summary, functions[:6], classes[:4], imports)


def _extract_js_ts_info(source_code: str) -> tuple[str, list[str], list[str], list[str]]:
    """Return (summary, functions, classes, raw_relative_specifiers)."""
    imports = [m.group(1) for m in _JS_IMPORT_RE.finditer(source_code)]
    functions = re.findall(r"(?:export\s+)?(?:default\s+)?function\s+([A-Za-z0-9_]+)", source_code)
    classes = re.findall(r"(?:export\s+)?class\s+([A-Za-z0-9_]+)", source_code)
    parts = []
    if classes:
        parts.append(f"{len(classes)} class{'es' if len(classes) != 1 else ''}")
    if functions:
        parts.append(f"{len(functions)} component{'s' if len(functions) != 1 else ''}/fn")
    summary = " · ".join(parts) if parts else "Frontend source module"
    return (summary, list(dict.fromkeys(functions))[:6], list(dict.fromkeys(classes))[:4], imports)


def _build_python_module_index(rel_paths: list[str]) -> dict[str, str]:
    index: dict[str, str] = {}
    for rel in rel_paths:
        p = Path(rel)
        if p.suffix.lower() != ".py":
            continue
        if p.name == "__init__.py":
            mod = ".".join(p.parent.parts)
            if mod:
                index[mod] = rel
        else:
            mod = ".".join(p.with_suffix("").parts)
            index[mod] = rel
    return index


def _resolve_js_import(source_rel: str, specifier: str, known_set: set[str]) -> str | None:
    if not specifier.startswith("."):
        return None
    base_dir = Path(source_rel).parent
    raw_target = (base_dir / specifier).as_posix()
    # Normalize ../ and ./
    parts: list[str] = []
    for part in raw_target.split("/"):
        if part in {"", "."}:
            continue
        if part == "..":
            if parts:
                parts.pop()
        else:
            parts.append(part)
    norm = "/".join(parts)
    candidates = [
        norm,
        *(f"{norm}{ext}" for ext in (".ts", ".tsx", ".js", ".jsx", ".css")),
        *(f"{norm}/index{ext}" for ext in (".ts", ".tsx", ".js", ".jsx")),
    ]
    for candidate in candidates:
        if candidate in known_set and candidate != source_rel:
            return candidate
    return None


class ArchitectureService:
    """Build static architecture flow diagrams for indexed repositories."""

    def build_diagram(
        self,
        repository_path: str | Path,
        session_id: str,
        include_tests: bool = False,
        max_nodes: int = 36,
    ) -> ArchitectureDiagramResponse:
        repo_root = Path(repository_path).resolve()
        discovered = discover_files(repo_root)

        code_files: list[tuple[Path, str]] = []
        for file_path in discovered:
            if file_path.suffix.lower() not in CODE_EXTENSIONS:
                continue
            rel = _normalize_rel(file_path, repo_root)
            if not include_tests and _is_test_path(rel):
                continue
            # Skip empty package __init__.py markers to keep diagram clean
            if file_path.name == "__init__.py" and file_path.stat().st_size < 120:
                continue
            code_files.append((file_path, rel))

        rel_paths = [rel for _, rel in code_files]
        known_set = set(rel_paths)
        py_index = _build_python_module_index(rel_paths)

        nodes_by_id: dict[str, DiagramNode] = {}
        raw_edges: list[tuple[str, str]] = []
        uses_fastapi = False
        uses_gemini_or_faiss = False
        entry_ids: list[str] = []

        for file_path, rel in code_files:
            content = read_file_content(file_path)
            line_count = content.count("\n") + (1 if content else 0)
            ext = file_path.suffix.lower()
            group = _classify_group(rel)
            if group == "ENTRYPOINTS":
                entry_ids.append(rel)

            if ext == ".py":
                summary, functions, classes, raw_imports = _extract_python_info(content, rel)
                if "fastapi" in content.lower():
                    uses_fastapi = True
                if any(tok in content.lower() for tok in ("google_genai", "faiss", "sentence_transformers")):
                    uses_gemini_or_faiss = True
                resolved_targets: set[str] = set()
                for mod in raw_imports:
                    target = py_index.get(mod)
                    if target and target != rel:
                        resolved_targets.add(target)
            elif ext in JS_TS_EXTENSIONS:
                summary, functions, classes, raw_imports = _extract_js_ts_info(content)
                resolved_targets = set()
                for spec in raw_imports:
                    target = _resolve_js_import(rel, spec, known_set)
                    if target and target != rel:
                        resolved_targets.add(target)
            else:
                summary, functions, classes, resolved_targets = (
                    f"{detect_language(rel).capitalize()} source file",
                    [],
                    [],
                    set(),
                )

            nodes_by_id[rel] = DiagramNode(
                id=rel,
                label=_humanize_name(rel),
                file=file_path.name,
                path=rel,
                group=group,
                kind="module",
                language=detect_language(rel),
                summary=summary,
                line_count=line_count,
                functions=functions,
                classes=classes,
            )

            for target in resolved_targets:
                raw_edges.append((rel, target))

        # Deduplicate edges
        unique_edges = list(dict.fromkeys(raw_edges))

        # Keep most important nodes across ALL layers when repo exceeds max_nodes
        truncated = False
        if len(nodes_by_id) > max_nodes:
            truncated = True
            degree = Counter()
            for src, dst in unique_edges:
                degree[src] += 1
                degree[dst] += 1

            by_group: dict[str, list[str]] = {}
            for nid, node in nodes_by_id.items():
                by_group.setdefault(node.group, []).append(nid)
            for gids in by_group.values():
                gids.sort(
                    key=lambda nid: (degree[nid], nodes_by_id[nid].line_count),
                    reverse=True,
                )

            # Round-robin pick highest-connectivity nodes per group so every layer stays visible
            kept_list: list[str] = []
            ordered_groups = [g for g in GROUP_ORDER if g in by_group]
            round_idx = 0
            while len(kept_list) < max_nodes:
                added = False
                for g in ordered_groups:
                    bucket = by_group[g]
                    if round_idx < len(bucket):
                        kept_list.append(bucket[round_idx])
                        added = True
                        if len(kept_list) >= max_nodes:
                            break
                if not added:
                    break
                round_idx += 1

            kept = set(kept_list)
            nodes_by_id = {nid: nodes_by_id[nid] for nid in kept_list}
            unique_edges = [(s, d) for s, d in unique_edges if s in kept and d in kept]
            entry_ids = [eid for eid in entry_ids if eid in kept]

        # Synthesize helpful external actor nodes when detected
        synthetic_nodes: list[DiagramNode] = []
        synthetic_edges: list[tuple[str, str, str, str]] = []

        primary_entry = entry_ids[0] if entry_ids else None
        if uses_fastapi and primary_entry:
            client_id = "__ext_http_client__"
            synthetic_nodes.append(
                DiagramNode(
                    id=client_id,
                    label="HTTP Client",
                    file="Browser / CLI",
                    path="external/http-client",
                    group="EXTERNAL",
                    kind="actor",
                    language="external",
                    summary="Sends REST requests to repository API routes",
                    line_count=0,
                    functions=[],
                    classes=[],
                )
            )
            synthetic_edges.append((client_id, primary_entry, "sends request", "dashed"))

        if uses_gemini_or_faiss:
            ai_candidates = [
                nid
                for nid, node in nodes_by_id.items()
                if any(k in node.file.lower() for k in ("llm", "embedding", "vector_store"))
            ]
            if ai_candidates:
                ai_id = "__ext_ai_runtime__"
                synthetic_nodes.append(
                    DiagramNode(
                        id=ai_id,
                        label="LLM & Vector Runtime",
                        file="Gemini / FAISS",
                        path="external/ai-runtime",
                        group="EXTERNAL",
                        kind="actor",
                        language="external",
                        summary="External embedding, similarity search, and chat model services",
                        line_count=0,
                        functions=[],
                        classes=[],
                    )
                )
                for target in ai_candidates[:2]:
                    synthetic_edges.append((target, ai_id, "queries runtime", "dashed"))

        all_nodes = [*synthetic_nodes, *nodes_by_id.values()]

        edges: list[DiagramEdge] = []
        for idx, (src, dst, label, style) in enumerate(synthetic_edges):
            edges.append(
                DiagramEdge(
                    id=f"ext-edge-{idx}",
                    source=src,
                    target=dst,
                    label=label,
                    style=style,
                )
            )

        for idx, (src, dst) in enumerate(unique_edges):
            s_group = nodes_by_id[src].group
            t_group = nodes_by_id[dst].group
            edges.append(
                DiagramEdge(
                    id=f"edge-{idx}",
                    source=src,
                    target=dst,
                    label=_infer_edge_label(s_group, t_group),
                    style="solid",
                )
            )

        present_groups = {node.group for node in all_nodes}
        groups = [
            DiagramGroup(
                id=gid,
                label=GROUP_META[gid][0],
                description=GROUP_META[gid][1],
            )
            for gid in GROUP_ORDER
            if gid in present_groups
        ]

        return ArchitectureDiagramResponse(
            session_id=session_id,
            repository_name=repo_root.name or str(repo_root),
            total_files=len(discovered),
            included_nodes=len(all_nodes),
            truncated=truncated,
            groups=groups,
            nodes=all_nodes,
            edges=edges,
        )
