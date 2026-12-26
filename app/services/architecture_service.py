"""MURPHY - Architecture Diagram Service.

Statically analyzes a repository to produce a clean 2D semantic-domain
architecture flow diagram showing logical clusters, hierarchical modules,
and labeled dependency edges. No LLM calls are required.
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
    "EXTERNAL": ("ACTORS", "Users and external clients invoking the system"),
    "API_SESSIONS": ("API AND SESSIONS", "Entrypoint, route handlers, auth, and session lifecycle"),
    "PARSING_INDEXING": ("CORE / PARSING / ENGINE", "Core runtime, parsing, compiling, chunking, and indexing"),
    "REPO_INTAKE": ("INTAKE / CLI / UTILITIES", "File discovery, networking, CLI tools, and shared utilities"),
    "RETRIEVAL_RAG": ("RETRIEVAL / AI / AGENTS", "RAG pipeline, prompts, embeddings, agents, and LLM"),
    "CONFIG_MODELS": ("DATA / CONFIG / MODELS", "Settings, schemas, databases, storage, and data models"),
    "RUNTIME": ("EXTERNAL RUNTIMES", "External LLM and embedding providers"),
    "FRONTEND_UI": ("FRONTEND AND UI", "Pages, components, styles, and browser clients"),
    "OTHER": ("SUPPORTING MODULES", "Additional repository modules"),
    "EXAMPLES": ("EXAMPLES", "Standalone sample and demo programs"),
    "TESTS": ("TESTS", "Automated unit and integration test suites"),
}

GROUP_ORDER = [
    "EXTERNAL",
    "API_SESSIONS",
    "PARSING_INDEXING",
    "REPO_INTAKE",
    "RETRIEVAL_RAG",
    "CONFIG_MODELS",
    "RUNTIME",
    "FRONTEND_UI",
    "OTHER",
    "EXAMPLES",
    "TESTS",
]

JS_TS_EXTENSIONS = {".js", ".jsx", ".ts", ".tsx"}
C_CPP_EXTENSIONS = {".c", ".cc", ".cpp", ".cxx", ".h", ".hh", ".hpp", ".hxx"}
CODE_EXTENSIONS = {".py", *JS_TS_EXTENSIONS, *C_CPP_EXTENSIONS, ".java", ".go", ".rs"}

_JS_IMPORT_RE = re.compile(
    r"""(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*)["']([^"']+)["']""",
)
_C_INCLUDE_RE = re.compile(r'^\s*#\s*include\s*["<]([^">]+)[">]', re.MULTILINE)
_C_CLASS_RE = re.compile(r"\b(?:class|struct)\s+([A-Za-z_][A-Za-z0-9_]*)\b(?:\s*[:{])")
_C_FUNC_RE = re.compile(
    r"^[ \t]*(?:(?:inline|static|virtual|explicit|constexpr)[ \t]+)*"
    r"[A-Za-z_][A-Za-z0-9_:<>]*[ \t*&]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\([^;\n{}]*\)[ \t]*(?:const[ \t]*)?(?:noexcept[ \t]*)?\{",
    re.MULTILINE,
)
_C_KEYWORDS = {"if", "for", "while", "switch", "catch", "return", "else", "sizeof"}

# Go / Rust / Java import & symbol extractors
_GO_IMPORT_SINGLE_RE = re.compile(r'^\s*import\s+(?:[A-Za-z0-9_.]+\s+)?"([^"]+)"', re.MULTILINE)
_GO_IMPORT_BLOCK_RE = re.compile(r"import\s*\(([\s\S]*?)\)")
_GO_IMPORT_PATH_RE = re.compile(r'"([^"]+)"')
_GO_FUNC_RE = re.compile(r"^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*\(", re.MULTILINE)
_GO_TYPE_RE = re.compile(r"^\s*type\s+([A-Za-z_][A-Za-z0-9_]*)\s+(?:struct|interface)\b", re.MULTILINE)

_RS_MOD_RE = re.compile(r"^\s*(?:pub\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*;", re.MULTILINE)
_RS_USE_RE = re.compile(r"^\s*(?:pub\s+)?use\s+(crate|super|self)::([A-Za-z0-9_:*{} ,]+);", re.MULTILINE)
_RS_FN_RE = re.compile(r"^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*[(<]", re.MULTILINE)
_RS_TYPE_RE = re.compile(r"^\s*(?:pub\s+)?(?:struct|enum|trait)\s+([A-Za-z_][A-Za-z0-9_]*)\b", re.MULTILINE)

_JAVA_IMPORT_RE = re.compile(r"^\s*import\s+(?:static\s+)?([A-Za-z0-9_.]+)\s*;", re.MULTILINE)
_JAVA_TYPE_RE = re.compile(r"\b(?:public\s+|final\s+|abstract\s+)*(?:class|interface|enum|record)\s+([A-Za-z_][A-Za-z0-9_]*)\b")
_JAVA_METHOD_RE = re.compile(
    r"^[ \t]*(?:public|private|protected)[ \t]+(?:static[ \t]+)?[A-Za-z0-9_<>,\[\]]+[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\(",
    re.MULTILINE,
)


def _normalize_rel(path: Path, repo_root: Path) -> str:
    return path.relative_to(repo_root).as_posix()


def _humanize_name(rel_path: str, is_fastapi_py: bool = False) -> str:
    p = Path(rel_path)
    stem = p.stem
    lower_stem = stem.lower()
    ext = p.suffix.lower()

    # Only call Python FastAPI entrypoint "FastAPI App"; label other main.* accurately.
    if lower_stem == "main":
        return "FastAPI App" if (ext == ".py" and is_fastapi_py) else "Main Entrypoint"

    # Friendly concise titles for common architectural modules
    exact_map = {
        "app": "App Entry",
        "config": "Application Settings",
        "api_models": "API Schemas",
        "parsed_file": "Parsed File Model",
        "file_metadata": "File Metadata",
        "session_service": "Session Registry",
        "repository_indexing_service": "Repository Indexer",
        "indexing_service": "Document Indexing",
        "chunking_service": "Code Chunking",
        "repository_service": "Repository Handling",
        "temporary_workspace": "Temporary Workspace",
        "rag_service": "RAG Pipeline",
        "llm_service": "LLM Service",
        "prompt_service": "Prompt Construction",
        "vector_store_service": "FAISS Vector Store",
        "embedding_service": "Embedding Provider",
        "python_parser": "Python Parser",
        "generic_parser": "Generic Parser",
        "architecture_service": "Architecture Graph",
    }
    if lower_stem in exact_map:
        return exact_map[lower_stem]

    if stem == "__init__":
        parent = p.parent.name or "root"
        return f"{parent.replace('_', ' ').replace('-', ' ').title()} Package"

    # Split camelCase/PascalCase cleanly (e.g. AppRoutes -> App Routes, NovaUI -> Nova UI)
    words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", stem)
    words = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", words)
    words = words.replace("_", " ").replace("-", " ")
    acronyms = {"api", "rag", "llm", "ui", "db", "cli", "hmr", "mcp", "sql", "http", "sse", "ast"}
    cleaned = " ".join(
        word.upper() if word.lower() in acronyms else word.capitalize()
        for word in words.split()
    )

    # Append API suffix for concise router names inside api/
    parts_lower = [part.lower() for part in p.parts]
    if any(part in {"api", "routes", "routers"} for part in parts_lower):
        return cleaned if cleaned.endswith("API") else f"{cleaned} API"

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


def _is_example_path(rel_path: str) -> bool:
    parts = [part.lower() for part in Path(rel_path).parts]
    stem = Path(rel_path).stem.lower()
    return (
        "examples" in parts
        or "example" in parts
        or "demos" in parts
        or stem.endswith("_example")
        or stem.startswith("example_")
        or stem.endswith("-example")
        or stem.startswith("demo_")
        or stem.endswith("_demo")
    )


def _classify_group(rel_path: str) -> str:
    p = Path(rel_path)
    parts = [part.lower() for part in p.parts]
    name = p.name.lower()
    stem = p.stem.lower()

    if _is_test_path(rel_path):
        return "TESTS"
    if _is_example_path(rel_path):
        return "EXAMPLES"
    if (
        any(part in {"frontend", "components", "pages", "views", "ui", "web", "public", "styles"} for part in parts)
        or any(k in stem for k in ("novaui", "hmr", "component", "widget", "renderer", "template"))
    ):
        return "FRONTEND_UI"
    if name in {"main.py", "app.py", "server.py", "main.cpp", "main.c", "main.go", "main.rs", "app.js", "app.ts", "index.js", "index.ts"}:
        return "API_SESSIONS"
    if (
        any(part in {"api", "routes", "routers", "controllers", "endpoints", "middleware"} for part in parts)
        or any(k in stem for k in ("route", "session", "auth", "httplib", "http", "mcp", "server", "controller", "handler", "middleware", "endpoint"))
    ):
        return "API_SESSIONS"
    if any(k in stem for k in ("rag", "llm", "prompt", "vector_store", "embedding", "retriev", "agent")):
        return "RETRIEVAL_RAG"
    if (
        any(part in {"models", "schemas", "entities", "db", "database", "storage"} for part in parts)
        or stem in {"config", "settings"}
        or any(k in stem for k in ("database", "sqlite", "storage", "cache", "checkpoint", "schema", "config", "setting"))
    ):
        return "CONFIG_MODELS"
    if (
        any(part in {"parsers", "compiler", "engine", "runtime"} for part in parts)
        or any(k in stem for k in ("chunk", "indexing", "parser", "compiler", "graph", "ast", "build", "bundle", "watcher", "registry", "lexer", "compile"))
    ):
        return "PARSING_INDEXING"
    if (
        any(part in {"utils", "helpers", "lib", "common", "scripts", "tools", "cli"} for part in parts)
        or any(k in stem for k in ("repository_service", "workspace", "code_cleaner", "language_detector", "discovery", "upload", "fetch", "telemetry", "cli", "client", "stream", "helper", "util"))
    ):
        return "REPO_INTAKE"
    if any(part in {"services", "core", "src", "include"} for part in parts):
        return "PARSING_INDEXING"
    return "OTHER"


def _infer_edge_label(src: DiagramNode, dst: DiagramNode) -> str:
    sf = src.file.lower()
    df = dst.file.lower()
    if src.group == "EXTERNAL":
        return "uses API"
    if dst.group == "RUNTIME":
        if "llm" in sf:
            return "configures model"
        if "embed" in sf:
            return "creates provider"
        return "queries runtime"
    if sf == "main.py" and dst.group == "API_SESSIONS":
        return "mounts route"
    if df == "session_service.py":
        if "status" in sf:
            return "checks session"
        if "history" in sf:
            return "reads history"
        if "files" in sf:
            return "reads session"
        if "query" in sf:
            return "gets session"
        return "manages session"
    if "repository_indexing" in df:
        return "builds index"
    if "repository_service" in df:
        return "extracts & discovers"
    if "workspace" in df:
        return "creates workspace"
    if "parser" in df:
        return "selects parser"
    if "indexing_service" in df:
        return "indexes files"
    if "chunking_service" in df:
        return "chunks content"
    if "rag_service" in df:
        return "invokes query" if src.group == "API_SESSIONS" else "builds service"
    if "llm_service" in df:
        return "generates answer"
    if "prompt_service" in df:
        return "builds prompt"
    if "vector_store" in df:
        return "stores chunks" if "indexing" in sf else "retrieves docs"
    if "embedding_service" in df:
        return "creates vectors"
    if df == "config.py":
        return "loads settings"
    if "parsed_file" in df:
        return "creates model" if src.group == "PARSING_INDEXING" else "reads structure"
    if "api_models" in df:
        return "returns schema" if "repository" in sf else "validates schema"
    if src.group == "FRONTEND_UI" and dst.group == "FRONTEND_UI":
        return "renders"
    if src.group == "EXAMPLES":
        return "demonstrates"
    if src.group == "TESTS":
        return "tests"
    # Generic multi-language labels
    if any(k in df for k in ("database", "sqlite", "db.", "storage", "cache")):
        return "queries storage"
    if any(k in df for k in ("auth", "session")):
        return "checks auth" if "auth" in df else "uses session"
    if Path(df).suffix.lower() in {".h", ".hh", ".hpp", ".hxx"}:
        return "includes"
    if dst.group == "CONFIG_MODELS":
        return "loads config"
    if dst.group == "PARSING_INDEXING":
        return "invokes"
    return "uses"


def _extract_python_info(
    source_code: str,
    rel_path: str,
) -> tuple[str, list[str], list[str], list[str]]:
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


def _extract_c_cpp_info(source_code: str) -> tuple[str, list[str], list[str], list[str]]:
    includes = [m.group(1) for m in _C_INCLUDE_RE.finditer(source_code)]
    classes = list(dict.fromkeys(_C_CLASS_RE.findall(source_code)))
    raw_funcs = _C_FUNC_RE.findall(source_code)
    functions = [f for f in dict.fromkeys(raw_funcs) if f not in _C_KEYWORDS]
    parts = []
    if classes:
        parts.append(f"{len(classes)} type{'s' if len(classes) != 1 else ''}")
    if functions:
        parts.append(f"{len(functions)} function{'s' if len(functions) != 1 else ''}")
    summary = " · ".join(parts) if parts else "C/C++ source module"
    return (summary, functions[:6], classes[:4], includes)


def _resolve_c_include(
    source_rel: str,
    specifier: str,
    known_set: set[str],
    by_basename: dict[str, list[str]],
) -> str | None:
    clean_spec = specifier.replace("\\", "/").strip()
    if not clean_spec:
        return None

    base_dir = Path(source_rel).parent
    raw_candidates = [
        (base_dir / clean_spec).as_posix(),
        clean_spec,
        f"include/{clean_spec}",
        f"src/{clean_spec}",
    ]

    for raw in raw_candidates:
        parts: list[str] = []
        for part in raw.split("/"):
            if part in {"", "."}:
                continue
            if part == "..":
                if parts:
                    parts.pop()
            else:
                parts.append(part)
        norm = "/".join(parts)
        if norm in known_set and norm != source_rel:
            return norm

    # Suffix match (e.g. #include "nova/graph.hpp" matching "libs/nova/graph.hpp")
    for candidate in known_set:
        if candidate != source_rel and candidate.endswith(f"/{clean_spec}"):
            return candidate

    # Unique basename fallback (e.g. #include "Database.hpp")
    basename = Path(clean_spec).name.lower()
    matches = [m for m in by_basename.get(basename, []) if m != source_rel]
    if len(matches) == 1:
        return matches[0]
    return None


def _extract_go_info(
    source_code: str,
    rel_path: str,
    known_set: set[str],
) -> tuple[str, list[str], list[str], set[str]]:
    imports = set(_GO_IMPORT_SINGLE_RE.findall(source_code))
    for block in _GO_IMPORT_BLOCK_RE.findall(source_code):
        imports.update(_GO_IMPORT_PATH_RE.findall(block))
    functions = list(dict.fromkeys(_GO_FUNC_RE.findall(source_code)))[:6]
    types = list(dict.fromkeys(_GO_TYPE_RE.findall(source_code)))[:4]

    targets: set[str] = set()
    go_files = [p for p in known_set if p.endswith(".go") and p != rel_path]
    for imp in imports:
        pkg_parts = [part for part in imp.split("/") if part]
        if not pkg_parts:
            continue
        for suffix_len in (min(3, len(pkg_parts)), 2, 1):
            suffix = "/".join(pkg_parts[-suffix_len:])
            matches = [
                gf for gf in go_files
                if Path(gf).parent.as_posix() == suffix
                or Path(gf).parent.as_posix().endswith(f"/{suffix}")
            ]
            if matches:
                # Link to first non-test file in that package (keeps graph crisp)
                matches.sort()
                targets.add(matches[0])
                break

    summary = " · ".join(
        part
        for part in (
            f"{len(types)} type{'s' if len(types) != 1 else ''}" if types else "",
            f"{len(functions)} func{'s' if len(functions) != 1 else ''}" if functions else "",
        )
        if part
    ) or "Go source module"
    return (summary, functions, types, targets)


def _extract_rust_info(
    source_code: str,
    rel_path: str,
    known_set: set[str],
) -> tuple[str, list[str], list[str], set[str]]:
    functions = list(dict.fromkeys(_RS_FN_RE.findall(source_code)))[:6]
    types = list(dict.fromkeys(_RS_TYPE_RE.findall(source_code)))[:4]
    parent = Path(rel_path).parent
    targets: set[str] = set()

    for mod in _RS_MOD_RE.findall(source_code):
        for cand in (
            (parent / f"{mod}.rs").as_posix(),
            (parent / mod / "mod.rs").as_posix(),
        ):
            if cand in known_set and cand != rel_path:
                targets.add(cand)

    for scope, path_expr in _RS_USE_RE.findall(source_code):
        first_seg = path_expr.split("::")[0].split("{")[0].strip()
        if not first_seg or first_seg == "*":
            continue
        base_dir = Path("src") if scope == "crate" else (parent.parent if scope == "super" else parent)
        for cand in (
            (base_dir / f"{first_seg}.rs").as_posix(),
            (base_dir / first_seg / "mod.rs").as_posix(),
        ):
            if cand in known_set and cand != rel_path:
                targets.add(cand)

    summary = " · ".join(
        part
        for part in (
            f"{len(types)} type{'s' if len(types) != 1 else ''}" if types else "",
            f"{len(functions)} fn{'s' if len(functions) != 1 else ''}" if functions else "",
        )
        if part
    ) or "Rust source module"
    return (summary, functions, types, targets)


def _extract_java_info(
    source_code: str,
    rel_path: str,
    known_set: set[str],
) -> tuple[str, list[str], list[str], set[str]]:
    types = list(dict.fromkeys(_JAVA_TYPE_RE.findall(source_code)))[:4]
    methods = list(dict.fromkeys(_JAVA_METHOD_RE.findall(source_code)))[:6]
    targets: set[str] = set()
    java_files = [p for p in known_set if p.endswith(".java") and p != rel_path]

    for imp in _JAVA_IMPORT_RE.findall(source_code):
        if imp.endswith(".*"):
            continue
        rel_suffix = "/".join(imp.split(".")) + ".java"
        for jf in java_files:
            if jf == rel_suffix or jf.endswith(f"/{rel_suffix}"):
                targets.add(jf)
                break

    summary = " · ".join(
        part
        for part in (
            f"{len(types)} type{'s' if len(types) != 1 else ''}" if types else "",
            f"{len(methods)} method{'s' if len(methods) != 1 else ''}" if methods else "",
        )
        if part
    ) or "Java source class"
    return (summary, methods, types, targets)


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
    """Build static semantic architecture flow diagrams for repositories."""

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
            if not include_tests and (_is_test_path(rel) or _is_example_path(rel)):
                continue
            # Skip tiny package markers and base abstract stubs to keep diagram clean
            if file_path.name == "__init__.py" and file_path.stat().st_size < 500:
                continue
            code_files.append((file_path, rel))

        rel_paths = [rel for _, rel in code_files]
        known_set = set(rel_paths)
        py_index = _build_python_module_index(rel_paths)
        by_basename: dict[str, list[str]] = {}
        for rel in rel_paths:
            by_basename.setdefault(Path(rel).name.lower(), []).append(rel)

        nodes_by_id: dict[str, DiagramNode] = {}
        raw_edges: list[tuple[str, str]] = []
        uses_fastapi = False
        uses_gemini = False
        uses_st = False
        entry_ids: list[str] = []

        for file_path, rel in code_files:
            content = read_file_content(file_path)
            lower_content = content.lower()
            line_count = content.count("\n") + (1 if content else 0)
            ext = file_path.suffix.lower()
            group = _classify_group(rel)
            is_fastapi_py = ext == ".py" and "fastapi" in lower_content
            if file_path.name.lower() in {
                "main.py",
                "app.py",
                "server.py",
                "main.cpp",
                "main.c",
                "main.go",
                "main.rs",
            } and group == "API_SESSIONS":
                entry_ids.append(rel)

            if ext == ".py":
                summary, functions, classes, raw_imports = _extract_python_info(content, rel)
                if "fastapi" in lower_content:
                    uses_fastapi = True
                if "google_genai" in lower_content or "chatgooglegenerativeai" in lower_content:
                    uses_gemini = True
                if "sentence_transformers" in lower_content or "sentencetransformer" in lower_content:
                    uses_st = True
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
            elif ext in C_CPP_EXTENSIONS:
                summary, functions, classes, raw_includes = _extract_c_cpp_info(content)
                resolved_targets = set()
                for spec in raw_includes:
                    target = _resolve_c_include(rel, spec, known_set, by_basename)
                    if target and target != rel:
                        resolved_targets.add(target)
                # Also link header <-> matching .cpp/.c implementation if neither included the other
                if ext in {".cpp", ".cc", ".cxx", ".c"}:
                    stem_lower = file_path.stem.lower()
                    for header_ext in (".hpp", ".h", ".hh", ".hxx"):
                        for cand in by_basename.get(f"{stem_lower}{header_ext}", []):
                            if cand != rel:
                                resolved_targets.add(cand)
            elif ext == ".go":
                summary, functions, classes, resolved_targets = _extract_go_info(content, rel, known_set)
            elif ext == ".rs":
                summary, functions, classes, resolved_targets = _extract_rust_info(content, rel, known_set)
            elif ext == ".java":
                summary, functions, classes, resolved_targets = _extract_java_info(content, rel, known_set)
            else:
                summary, functions, classes, resolved_targets = (
                    f"{detect_language(rel).capitalize()} source file",
                    [],
                    [],
                    set(),
                )

            nodes_by_id[rel] = DiagramNode(
                id=rel,
                label=_humanize_name(rel, is_fastapi_py=is_fastapi_py),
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

        unique_edges = list(dict.fromkeys(raw_edges))

        # Layer-balanced truncation when repo exceeds max_nodes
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

        # Synthesize clear top actor & bottom external runtime nodes
        synthetic_nodes: list[DiagramNode] = []
        synthetic_edges: list[tuple[str, str, str, str]] = []

        primary_entry = entry_ids[0] if entry_ids else None
        if primary_entry and (uses_fastapi or unique_edges):
            actor_id = "__ext_http_client__"
            synthetic_nodes.append(
                DiagramNode(
                    id=actor_id,
                    label="Developer",
                    file="Client / Browser",
                    path="external/developer",
                    group="EXTERNAL",
                    kind="actor",
                    language="external",
                    summary="Interacts with repository APIs and UI",
                    line_count=0,
                    functions=[],
                    classes=[],
                )
            )
            synthetic_edges.append((actor_id, primary_entry, "uses API" if uses_fastapi else "runs app", "solid"))

        if uses_gemini:
            gemini_id = "__ext_gemini__"
            synthetic_nodes.append(
                DiagramNode(
                    id=gemini_id,
                    label="Google Gemini",
                    file="LLM & Embeddings",
                    path="external/gemini",
                    group="RUNTIME",
                    kind="actor",
                    language="external",
                    summary="External Gemini chat & embedding API",
                    line_count=0,
                    functions=[],
                    classes=[],
                )
            )
            for nid, node in nodes_by_id.items():
                if node.file.lower() in {"llm_service.py", "embedding_service.py"}:
                    synthetic_edges.append(
                        (nid, gemini_id, "configures model" if "llm" in node.file.lower() else "creates provider", "solid")
                    )

        if uses_st:
            st_id = "__ext_sentence_transformers__"
            synthetic_nodes.append(
                DiagramNode(
                    id=st_id,
                    label="Sentence Transformers",
                    file="Local Embeddings",
                    path="external/sentence-transformers",
                    group="RUNTIME",
                    kind="actor",
                    language="external",
                    summary="Local HuggingFace embedding fallback provider",
                    line_count=0,
                    functions=[],
                    classes=[],
                )
            )
            for nid, node in nodes_by_id.items():
                if node.file.lower() == "embedding_service.py":
                    synthetic_edges.append((nid, st_id, "creates provider", "solid"))

        all_nodes = [*synthetic_nodes, *nodes_by_id.values()]
        node_lookup = {n.id: n for n in all_nodes}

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
            edges.append(
                DiagramEdge(
                    id=f"edge-{idx}",
                    source=src,
                    target=dst,
                    label=_infer_edge_label(node_lookup[src], node_lookup[dst]),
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
