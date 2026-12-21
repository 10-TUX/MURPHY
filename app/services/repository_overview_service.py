"""MURPHY - Repository Overview Service.

Builds a compact, zero-LLM structural overview (directory layout, semantic
architecture groups, key symbols, dependency edges) plus high-signal entrypoint
document snippets so RAG can answer broad "how does this repository work?"
questions accurately without hallucinating.
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path

from langchain_core.documents import Document

from app.services.architecture_service import ArchitectureService
from app.services.repository_service import discover_files, read_file_content
from app.utils.language_detector import detect_language


_ENTRYPOINT_PRIORITIES: tuple[str, ...] = (
    "readme.md",
    "main.py",
    "app.py",
    "server.py",
    "index.py",
    "manage.py",
    "src/main.py",
    "src/app.py",
    "app/main.py",
    "src/main.tsx",
    "src/main.ts",
    "src/app.tsx",
    "src/index.tsx",
    "src/index.ts",
    "src/index.js",
    "frontend/src/main.tsx",
    "frontend/src/app.tsx",
    "index.ts",
    "index.js",
    "pyproject.toml",
    "package.json",
)

_MAX_FILE_LIST = 100
_MAX_EDGES = 45
_MAX_ENTRYPOINT_DOCS = 4
_MAX_ENTRYPOINT_CHARS = 1800


def _read_entrypoint_snippet(file_path: Path, rel_path: str) -> Document | None:
    """Read the leading snippet of an entrypoint file with exact 1-based line metadata."""
    try:
        raw = read_file_content(file_path)
    except OSError:
        return None

    text = raw.strip()
    if not text:
        return None

    if len(raw) > _MAX_ENTRYPOINT_CHARS:
        cut = raw.rfind("\n", 0, _MAX_ENTRYPOINT_CHARS)
        snippet = raw[:cut] if cut > 0 else raw[:_MAX_ENTRYPOINT_CHARS]
    else:
        snippet = raw

    end_line = max(1, snippet.count("\n") + 1)
    if snippet.endswith("\n"):
        end_line = max(1, end_line - 1)

    return Document(
        page_content=snippet,
        metadata={
            "source": rel_path,
            "start_line": 1,
            "end_line": end_line,
            "language": detect_language(file_path.name),
            "kind": "entrypoint",
        },
    )


def _select_entrypoint_docs(
    repo_root: Path,
    discovered: list[Path],
) -> list[Document]:
    """Select up to _MAX_ENTRYPOINT_DOCS high-signal repository overview/entry files."""
    by_lower: dict[str, tuple[Path, str]] = {}
    for fp in discovered:
        rel = fp.relative_to(repo_root).as_posix()
        by_lower[rel.lower()] = (fp, rel)

    selected: list[Document] = []
    seen: set[str] = set()

    for candidate in _ENTRYPOINT_PRIORITIES:
        match = by_lower.get(candidate)
        if not match:
            continue
        fp, rel = match
        if rel in seen:
            continue
        doc = _read_entrypoint_snippet(fp, rel)
        if doc is not None:
            selected.append(doc)
            seen.add(rel)
        if len(selected) >= _MAX_ENTRYPOINT_DOCS:
            return selected

    # Fallback: match any root-level README.* if not already picked
    if len(selected) < _MAX_ENTRYPOINT_DOCS:
        for lower_rel, (fp, rel) in sorted(by_lower.items()):
            if "/" not in lower_rel and lower_rel.startswith("readme") and rel not in seen:
                doc = _read_entrypoint_snippet(fp, rel)
                if doc is not None:
                    selected.append(doc)
                    seen.add(rel)
                if len(selected) >= _MAX_ENTRYPOINT_DOCS:
                    break

    return selected


def build_repository_overview(
    repository_path: str | Path,
) -> tuple[str, list[Document]]:
    """Build a compact textual architecture overview and entrypoint snippets.

    Returns ``(overview_text, entrypoint_docs)``. Never invokes an LLM and
    never raises on small or unusual repositories.
    """
    repo_root = Path(repository_path).resolve()
    if not repo_root.exists() or not repo_root.is_dir():
        return "", []

    discovered = discover_files(repo_root)
    if not discovered:
        return "", []

    rel_paths = sorted(fp.relative_to(repo_root).as_posix() for fp in discovered)
    lang_counts = Counter(detect_language(fp.name) for fp in discovered)
    lang_summary = ", ".join(
        f"{lang} ({count})" for lang, count in lang_counts.most_common(8)
    )

    lines: list[str] = [
        f"Repository: {repo_root.name}",
        f"Supported files: {len(rel_paths)}",
        f"Languages: {lang_summary}",
        "",
        "File tree:",
    ]

    shown_files = rel_paths[:_MAX_FILE_LIST]
    lines.extend(f"- {rel}" for rel in shown_files)
    if len(rel_paths) > _MAX_FILE_LIST:
        lines.append(f"- ... (+{len(rel_paths) - _MAX_FILE_LIST} more files)")

    try:
        diagram = ArchitectureService().build_diagram(
            repository_path=repo_root,
            session_id="overview",
            include_tests=False,
            max_nodes=40,
        )
    except Exception:
        diagram = None

    if diagram is not None and diagram.nodes:
        nodes_by_id = {n.id: n for n in diagram.nodes}
        lines.append("")
        lines.append("Architecture layers & key modules:")
        for group in diagram.groups:
            group_nodes = [n for n in diagram.nodes if n.group == group.id]
            if not group_nodes:
                continue
            lines.append(f"[{group.label}] {group.description}")
            for node in group_nodes[:12]:
                symbols = [*node.classes[:3], *node.functions[:4]]
                sym_suffix = f" (symbols: {', '.join(symbols)})" if symbols else ""
                lines.append(f"  - {node.path} — {node.label}{sym_suffix}")

        if diagram.edges:
            lines.append("")
            lines.append("Key dependency / execution flow edges:")
            for edge in diagram.edges[:_MAX_EDGES]:
                src = nodes_by_id.get(edge.source)
                dst = nodes_by_id.get(edge.target)
                if not src or not dst:
                    continue
                verb = f" [{edge.label}]" if edge.label else ""
                lines.append(f"  - {src.path} -> {dst.path}{verb}")
            if len(diagram.edges) > _MAX_EDGES:
                lines.append(
                    f"  - ... (+{len(diagram.edges) - _MAX_EDGES} more edges)"
                )

    entrypoint_docs = _select_entrypoint_docs(repo_root, discovered)
    return "\n".join(lines), entrypoint_docs
