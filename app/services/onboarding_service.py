"""MURPHY - Contributor Onboarding Service.

Statically extracts setup/run/test/lint commands, CI workflow names,
contributing guidelines, tech stack badges, and recommended starter files
for open-source contributors. Zero LLM calls required.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import re

from app.models.api_models import (
    OnboardingCommand,
    OnboardingPackResponse,
    StarterFile,
)
from app.services.repository_service import discover_files, read_file_content


_DOC_CANDIDATES = (
    "readme.md",
    "contributing.md",
    "code_of_conduct.md",
    "architecture.md",
    "docs/contributing.md",
    "docs/development.md",
    "docs/setup.md",
)

_STARTER_PRIORITY: tuple[tuple[str, str], ...] = (
    ("readme.md", "Project purpose, features, and high-level setup"),
    ("contributing.md", "Contribution rules, style guide, and PR workflow"),
    ("main.py", "Primary Python application entrypoint"),
    ("app.py", "Primary Python application entrypoint"),
    ("server.py", "Server entrypoint and request routing"),
    ("main.cpp", "Primary C++ application entrypoint"),
    ("main.c", "Primary C application entrypoint"),
    ("main.go", "Primary Go application entrypoint"),
    ("main.rs", "Primary Rust application entrypoint"),
    ("src/main.tsx", "Frontend application bootstrap"),
    ("src/app.tsx", "Root UI shell and routing"),
    ("frontend/src/main.tsx", "Frontend application bootstrap"),
    ("frontend/src/app.tsx", "Root UI shell and routing"),
    ("pyproject.toml", "Python packaging, dependencies, and tool configs"),
    ("package.json", "JS/TS scripts, dependencies, and dev tooling"),
    ("cmakelists.txt", "C/C++ build configuration and targets"),
    ("cargo.toml", "Rust crate manifest and dependencies"),
    ("go.mod", "Go module definition and dependencies"),
)

_CODE_FENCE_RE = re.compile(r"```(?:bash|sh|shell|console|powershell|zsh)?\s*\n(.*?)```", re.DOTALL | re.IGNORECASE)
_MAKEFILE_TARGET_RE = re.compile(r"^([A-Za-z0-9_.-]+)\s*:(?!=)", re.MULTILINE)


def _find_workflow_files(repo_root: Path) -> list[Path]:
    wf_dir = repo_root / ".github" / "workflows"
    if not wf_dir.is_dir():
        return []
    return sorted(
        p for p in wf_dir.iterdir() if p.is_file() and p.suffix.lower() in {".yml", ".yaml"}
    )


def _strip_inline_markdown(text: str) -> str:
    """Remove lightweight inline Markdown markers so plain-text cards render cleanly."""
    clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    clean = re.sub(r"\*\*([^*]+)\*\*", r"\1", clean)
    clean = re.sub(r"__([^_]+)__", r"\1", clean)
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = clean.replace("**", "").strip()
    return clean


def _extract_readme_summary(text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith(("#", "!", "[", "<", "```", ">", "---")):
            continue
        # Skip bare directory names / headings like "GoogleSolutionChallenge/"
        if stripped.endswith("/") and " " not in stripped:
            continue
        plain = _strip_inline_markdown(stripped)
        if len(plain) >= 28 and " " in plain:
            return plain[:240]
    return ""


def _extract_contributing_notes(text: str) -> list[str]:
    notes: list[str] = []
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith(("- ", "* ")) and 12 <= len(stripped) <= 180:
            clean = _strip_inline_markdown(stripped[2:].strip())
            if any(
                k in clean.lower()
                for k in ("pr", "pull request", "branch", "commit", "test", "lint", "issue", "fork", "style", "format")
            ):
                notes.append(clean)
        elif re.match(r"^\d+\.\s+", stripped) and 12 <= len(stripped) <= 180:
            notes.append(_strip_inline_markdown(re.sub(r"^\d+\.\s+", "", stripped)))
        if len(notes) >= 6:
            break
    return notes


def _classify_command(cmd: str) -> tuple[str, str] | None:
    lower = cmd.lower()
    if any(k in lower for k in ("pytest", "npm test", "pnpm test", "yarn test", "cargo test", "go test", "ctest", "unittest")):
        return ("TEST", "Run tests")
    if any(k in lower for k in ("eslint", "ruff", "flake8", "black", "mypy", "clippy", "prettier", "golangci-lint")):
        return ("LINT", "Lint / type-check")
    if any(k in lower for k in ("pip install", "npm install", "npm ci", "pnpm install", "yarn install", "poetry install", "cargo build", "cmake ")):
        return ("INSTALL", "Install / build")
    if any(k in lower for k in ("uvicorn", "npm run dev", "pnpm dev", "flask run", "python main.py", "cargo run", "go run", "docker compose up")):
        return ("RUN", "Start app")
    return None


def _extract_package_json_commands(pkg_path: Path, rel: str, commands: list[OnboardingCommand], stack: set[str]) -> None:
    try:
        data = json.loads(read_file_content(pkg_path))
    except (OSError, json.JSONDecodeError):
        return
    if not isinstance(data, dict):
        return

    deps = {
        **(data.get("dependencies") or {}),
        **(data.get("devDependencies") or {}),
    }
    for name, label in (
        ("react", "React"),
        ("next", "Next.js"),
        ("vue", "Vue"),
        ("vite", "Vite"),
        ("typescript", "TypeScript"),
        ("tailwindcss", "Tailwind CSS"),
        ("express", "Express"),
    ):
        if name in deps:
            stack.add(label)

    scripts = data.get("scripts")
    if not isinstance(scripts, dict):
        return
    prefix = "npm run"
    if rel != "package.json":
        subdir = str(Path(rel).parent.as_posix())
        prefix = f"npm --prefix {subdir} run"

    for key, cat, label in (
        ("dev", "RUN", "Dev server"),
        ("build", "INSTALL", "Build"),
        ("test", "TEST", "Tests"),
        ("lint", "LINT", "Lint"),
    ):
        if key in scripts:
            commands.append(
                OnboardingCommand(
                    category=cat,
                    label=label,
                    command=f"{prefix} {key}",
                    source=rel,
                )
            )


def _extract_ci_commands(wf_files: list[Path], repo_root: Path, commands: list[OnboardingCommand]) -> list[str]:
    names: list[str] = []
    for wf in wf_files:
        rel = wf.relative_to(repo_root).as_posix()
        names.append(wf.name)
        try:
            content = read_file_content(wf)
        except OSError:
            continue
        for line in content.splitlines():
            match = re.match(r"^\s*(?:-\s+)?run:\s*(.+)$", line)
            if match:
                cmd = match.group(1).strip().strip("\"'")
                if cmd and cmd != "|" and len(cmd) <= 120:
                    classified = _classify_command(cmd)
                    if classified:
                        cat, label = classified
                        commands.append(
                            OnboardingCommand(
                                category=cat,
                                label=f"{label} (CI)",
                                command=cmd,
                                source=rel,
                            )
                        )
    return names


class OnboardingService:
    """Build a structured, zero-LLM contributor onboarding pack."""

    def build_pack(self, repository_path: str | Path, session_id: str) -> OnboardingPackResponse:
        repo_root = Path(repository_path).resolve()
        discovered = discover_files(repo_root)
        by_lower = {
            fp.relative_to(repo_root).as_posix().lower(): (
                fp,
                fp.relative_to(repo_root).as_posix(),
            )
            for fp in discovered
        }

        stack: set[str] = set()
        commands: list[OnboardingCommand] = []
        docs_found: list[str] = []
        contributing_notes: list[str] = []
        summary = ""

        # Detect languages/frameworks quickly from repo structure
        exts = {fp.suffix.lower() for fp in discovered}
        if ".py" in exts:
            stack.add("Python")
        if ".ts" in exts or ".tsx" in exts:
            stack.add("TypeScript")
        elif ".js" in exts or ".jsx" in exts:
            stack.add("JavaScript")
        if exts & {".cpp", ".cc", ".cxx", ".hpp"}:
            stack.add("C++")
        elif ".c" in exts:
            stack.add("C")
        if ".go" in exts:
            stack.add("Go")
        if ".rs" in exts:
            stack.add("Rust")
        if ".java" in exts:
            stack.add("Java")

        for doc_key in _DOC_CANDIDATES:
            match = by_lower.get(doc_key)
            if not match:
                continue
            fp, rel = match
            docs_found.append(rel)
            try:
                text = read_file_content(fp)
            except OSError:
                continue
            if doc_key == "readme.md" and not summary:
                summary = _extract_readme_summary(text)
            if "contributing" in doc_key and not contributing_notes:
                contributing_notes = _extract_contributing_notes(text)
            # Extract runnable commands from fenced shell blocks
            for block in _CODE_FENCE_RE.findall(text):
                for line in block.splitlines():
                    cmd = line.strip().lstrip("$").strip()
                    if not cmd or cmd.startswith("#") or len(cmd) > 120:
                        continue
                    classified = _classify_command(cmd)
                    if classified:
                        cat, label = classified
                        commands.append(
                            OnboardingCommand(
                                category=cat,
                                label=label,
                                command=cmd,
                                source=rel,
                            )
                        )

        # Parse package.json manifests (root + immediate frontend subdir)
        for lower_rel, (fp, rel) in sorted(by_lower.items()):
            if lower_rel == "package.json" or (
                lower_rel.endswith("/package.json") and lower_rel.count("/") == 1
            ):
                _extract_package_json_commands(fp, rel, commands, stack)

        # Detect Python/Docker/CMake/Make tooling from root files (including non-supported names)
        for name, label in (
            ("requirements.txt", "pip"),
            ("pyproject.toml", "pyproject"),
            ("Dockerfile", "Docker"),
            ("docker-compose.yml", "Docker Compose"),
            ("CMakeLists.txt", "CMake"),
            ("Makefile", "Make"),
            ("Cargo.toml", "Cargo"),
            ("go.mod", "Go Modules"),
        ):
            candidate = repo_root / name
            if candidate.is_file():
                stack.add(label)
                if name == "requirements.txt":
                    commands.append(
                        OnboardingCommand(
                            category="INSTALL",
                            label="Install Python dependencies",
                            command="pip install -r requirements.txt",
                            source=name,
                        )
                    )
                elif name == "CMakeLists.txt":
                    commands.append(
                        OnboardingCommand(
                            category="INSTALL",
                            label="Configure & build CMake",
                            command="cmake -B build && cmake --build build",
                            source=name,
                        )
                    )
                elif name == "Makefile":
                    try:
                        targets = set(_MAKEFILE_TARGET_RE.findall(read_file_content(candidate)))
                    except OSError:
                        targets = set()
                    for t, cat, lbl in (
                        ("test", "TEST", "Make test"),
                        ("build", "INSTALL", "Make build"),
                        ("lint", "LINT", "Make lint"),
                        ("run", "RUN", "Make run"),
                    ):
                        if t in targets:
                            commands.append(
                                OnboardingCommand(
                                    category=cat,
                                    label=lbl,
                                    command=f"make {t}",
                                    source=name,
                                )
                            )

        # Parse GitHub Actions CI workflows
        wf_files = _find_workflow_files(repo_root)
        ci_workflows = _extract_ci_commands(wf_files, repo_root, commands)

        # Deduplicate commands while preserving order
        deduped_commands: list[OnboardingCommand] = []
        seen_cmds: set[str] = set()
        for cmd in commands:
            key = cmd.command.strip().lower()
            if key in seen_cmds:
                continue
            seen_cmds.add(key)
            deduped_commands.append(cmd)

        # Pick recommended starter files present in the repo
        starter_files: list[StarterFile] = []
        for candidate_key, reason in _STARTER_PRIORITY:
            if candidate_key in by_lower:
                _, rel = by_lower[candidate_key]
                starter_files.append(StarterFile(path=rel, reason=reason))
            elif (repo_root / candidate_key).is_file() and candidate_key in {
                "pyproject.toml",
                "cmakelists.txt",
                "cargo.toml",
                "go.mod",
            }:
                starter_files.append(StarterFile(path=candidate_key, reason=reason))
            if len(starter_files) >= 6:
                break

        # Detect FastAPI/pytest from requirements.txt for richer badges
        req_path = repo_root / "requirements.txt"
        if req_path.is_file():
            try:
                req_lower = read_file_content(req_path).lower()
                for pkg, label in (
                    ("fastapi", "FastAPI"),
                    ("pytest", "pytest"),
                    ("langchain", "LangChain"),
                    ("faiss", "FAISS"),
                    ("django", "Django"),
                    ("flask", "Flask"),
                ):
                    if pkg in req_lower:
                        stack.add(label)
                if "pytest" in req_lower:
                    if not any("pytest" in c.command.lower() for c in deduped_commands):
                        deduped_commands.append(
                            OnboardingCommand(
                                category="TEST",
                                label="Run pytest suite",
                                command="pytest -q",
                                source="requirements.txt",
                            )
                        )
            except OSError:
                pass

        # Clean summary fallback
        if not summary:
            top_langs = sorted(stack)[:4]
            lang_str = ", ".join(top_langs) if top_langs else "mixed source"
            summary = f"{repo_root.name} contains {len(discovered)} indexed source files ({lang_str})."

        return OnboardingPackResponse(
            session_id=session_id,
            repository_name=repo_root.name or os.path.basename(str(repo_root)),
            summary=summary,
            tech_stack=sorted(stack),
            commands=deduped_commands[:12],
            contributing_notes=contributing_notes,
            starter_files=starter_files,
            ci_workflows=ci_workflows,
            docs_found=docs_found,
        )
