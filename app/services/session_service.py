"""MURPHY — Session Management Service."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.services.rag_service import RAGService


@dataclass
class RepositorySession:
    """Stores state for an active MURPHY repository session."""

    session_id: str
    repository_path: Path
    source: str
    rag_service: RAGService | None = None


class SessionService:
    """Manage active repository sessions with optional disk persistence."""

    def __init__(self, registry_path: Path | None = None) -> None:
        self._sessions: dict[str, RepositorySession] = {}
        self._workspaces: dict[str, TemporaryDirectory] = {}
        self._workspace_dirs: dict[str, Path] = {}
        self._vectorstore_dirs: dict[str, Path] = {}
        self._registry_path: Path | None = registry_path

    def enable_persistence(self, registry_path: Path) -> None:
        """Enable atomic JSON persistence for session metadata."""
        self._registry_path = registry_path

    def _save_registry(self) -> None:
        if self._registry_path is None:
            return
        try:
            self._registry_path.parent.mkdir(parents=True, exist_ok=True)
            entries = []
            for session_id, session in self._sessions.items():
                vs_dir = self._vectorstore_dirs.get(session_id)
                ws_dir = self._workspace_dirs.get(session_id)
                if vs_dir is None:
                    continue
                entries.append(
                    {
                        "session_id": session_id,
                        "repository_path": str(session.repository_path),
                        "source": session.source,
                        "vectorstore_dir": str(vs_dir),
                        "workspace_dir": str(ws_dir) if ws_dir is not None else None,
                    }
                )
            tmp_path = self._registry_path.with_suffix(".tmp")
            tmp_path.write_text(json.dumps(entries, indent=2), encoding="utf-8")
            tmp_path.replace(self._registry_path)
        except OSError:
            pass

    def restore_from_registry(
        self,
        loader: Callable[[Path, Path], "RAGService"],
    ) -> int:
        """Restore persisted sessions whose repo path and FAISS index still exist."""
        if self._registry_path is None or not self._registry_path.is_file():
            return 0
        try:
            entries = json.loads(self._registry_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return 0

        if not isinstance(entries, list):
            return 0

        restored = 0
        for item in entries:
            if not isinstance(item, dict):
                continue
            sid = item.get("session_id")
            repo_raw = item.get("repository_path")
            vs_raw = item.get("vectorstore_dir")
            ws_raw = item.get("workspace_dir")
            source = item.get("source") or "local_path"
            if not sid or not repo_raw or not vs_raw or sid in self._sessions:
                continue

            repo_path = Path(repo_raw)
            vs_dir = Path(vs_raw)
            ws_dir = Path(ws_raw) if ws_raw else None
            if not repo_path.is_dir() or not (vs_dir / "index.faiss").is_file():
                continue

            try:
                rag = loader(vs_dir, repo_path)
            except Exception:
                continue

            session = RepositorySession(
                session_id=sid,
                repository_path=repo_path,
                source=source,
                rag_service=rag,
            )
            self._sessions[sid] = session
            self._vectorstore_dirs[sid] = vs_dir
            if ws_dir is not None and ws_dir.exists():
                self._workspace_dirs[sid] = ws_dir
            restored += 1

        self._save_registry()
        return restored

    def create_session(
        self,
        session_id: str,
        repository_path: Path,
        source: str,
        workspace: TemporaryDirectory | None = None,
        vectorstore_dir: Path | None = None,
        workspace_dir: Path | None = None,
    ) -> RepositorySession:
        """Create and store a repository session."""
        if session_id in self._sessions:
            raise ValueError(f"Session already exists: {session_id}")

        session = RepositorySession(
            session_id=session_id,
            repository_path=repository_path,
            source=source,
        )

        self._sessions[session_id] = session

        if workspace is not None:
            self._workspaces[session_id] = workspace

        if workspace_dir is not None:
            self._workspace_dirs[session_id] = workspace_dir

        if vectorstore_dir is not None:
            self._vectorstore_dirs[session_id] = vectorstore_dir

        self._save_registry()
        return session

    def get_session(self, session_id: str) -> RepositorySession | None:
        """Return an active session, if it exists."""

        return self._sessions.get(session_id)

    def has_session(self, session_id: str) -> bool:
        """Return whether a session exists."""
        return session_id in self._sessions

    def list_sessions(self) -> list[RepositorySession]:
        """Return all active sessions."""
        return list(self._sessions.values())

    def set_rag_service(
        self,
        session_id: str,
        rag_service: RAGService,
    ) -> None:
        """
        Attach a RAG service to an existing session.
        """
        session = self._sessions.get(session_id)
        if session is None:
            raise ValueError(f"Session not found: {session_id}")
        session.rag_service = rag_service

    def remove_session(self, session_id: str) -> None:
        """Remove a session and clean up its workspace and persisted index."""

        self._sessions.pop(session_id, None)

        workspace = self._workspaces.pop(session_id, None)
        if workspace is not None:
            workspace.cleanup()

        workspace_dir = self._workspace_dirs.pop(session_id, None)
        if workspace_dir is not None and workspace_dir.exists():
            shutil.rmtree(workspace_dir, ignore_errors=True)

        vectorstore_dir = self._vectorstore_dirs.pop(session_id, None)
        if vectorstore_dir is not None and vectorstore_dir.exists():
            shutil.rmtree(vectorstore_dir, ignore_errors=True)

        self._save_registry()

    def clear(self) -> None:
        """Remove all sessions and clean up their workspaces."""
        for session_id in list(self._sessions):
            self.remove_session(session_id)


# shared application-level session registry between API and worker
session_service = SessionService()
