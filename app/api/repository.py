import asyncio
import os
from pathlib import Path
import re
import shutil
import subprocess
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.core.config import get_settings
from app.services.session_service import session_service
from app.services.repository_indexing_service import RepositoryIndexingService

from app.models.api_models import RepositoryUploadResponse
from app.services.repository_service import (
    extract_repository,
    collect_file_metadata,
)


router = APIRouter(
    prefix="/api/repo",
    tags=["Repository"],
    responses={404: {"description": "Repository not found"}},
)


@router.post("/demo", status_code=201)
async def load_demo_repo() -> RepositoryUploadResponse:
    """Index the MURPHY repository itself as a one-click sample session."""
    demo_path = Path(__file__).resolve().parent.parent.parent
    file_metadata = collect_file_metadata(demo_path)

    # Reuse an already-indexed demo session pointing to this repository.
    for existing in session_service.list_sessions():
        if (
            existing.source == "demo"
            and existing.rag_service is not None
            and existing.repository_path.resolve() == demo_path.resolve()
        ):
            return RepositoryUploadResponse(
                status="success",
                source="demo",
                repository_path=str(demo_path),
                session_id=existing.session_id,
                file_count=len(file_metadata),
                files=[item.model_dump(mode="json") for item in file_metadata],
                message="Sample MURPHY repository loaded (cached session).",
            )

    session_id = str(uuid4())
    indexing_service = RepositoryIndexingService()
    settings = get_settings()
    vs_dir = _session_vectorstore_dir(session_id, settings)
    try:
        rag_service = await asyncio.to_thread(
            indexing_service.build_rag_service,
            demo_path,
            persist_dir=vs_dir,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    session_service.create_session(
        session_id=session_id,
        repository_path=demo_path,
        source="demo",
        vectorstore_dir=vs_dir,
    )
    session_service.set_rag_service(
        session_id=session_id,
        rag_service=rag_service,
    )

    return RepositoryUploadResponse(
        status="success",
        source="demo",
        repository_path=str(demo_path),
        session_id=session_id,
        file_count=len(file_metadata),
        files=[item.model_dump(mode="json") for item in file_metadata],
        message="Sample MURPHY repository indexed successfully.",
    )


_GITHUB_URL_RE = re.compile(
    r"^https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$"
)


def _normalize_github_url(raw_url: str) -> str:
    cleaned = raw_url.strip()
    match = _GITHUB_URL_RE.match(cleaned)
    if not match:
        raise HTTPException(
            status_code=400,
            detail="Only valid public https://github.com/<owner>/<repo> URLs are supported.",
        )
    owner, repo = match.groups()
    if owner in {".", ".."} or repo in {".", ".."} or ".." in owner or ".." in repo:
        raise HTTPException(
            status_code=400,
            detail="Invalid GitHub repository owner or name.",
        )
    return cleaned.rstrip("/")


def _session_vectorstore_dir(session_id: str, settings) -> Path | None:
    if not getattr(settings, "persist_sessions", False):
        return None
    base = Path(getattr(settings, "vectorstore_path", "./vectorstore"))
    return base / "sessions" / session_id


def _create_workspace_dir(prefix: str, session_id: str, settings) -> Path:
    base = Path(getattr(settings, "upload_dir", "./uploads")) / "sessions"
    ws_dir = base / f"{prefix}{session_id}"
    ws_dir.mkdir(parents=True, exist_ok=True)
    return ws_dir


@router.post("/upload", status_code=201)
async def upload_repo(
    file: UploadFile | None = File(default=None),
    repository_path: str | None = Form(default=None),
    github_url: str | None = Form(default=None),
) -> RepositoryUploadResponse:
    """
    Upload a zip file, provide a local path, or clone a public GitHub URL.
    """
    provided = sum(
        bool(item) for item in (file, repository_path, github_url)
    )

    if provided == 0:
        raise HTTPException(
            status_code=400,
            detail="Either a file or a repository path must be provided.",
        )

    if provided > 1:
        raise HTTPException(
            status_code=400,
            detail="Provide either a file or a repository path, not both.",
        )

    # Generate session id
    session_id = str(uuid4())
    indexing_service = RepositoryIndexingService()
    settings = get_settings()
    max_upload_bytes = settings.max_upload_size_mb * 1024 * 1024
    vs_dir = _session_vectorstore_dir(session_id, settings)

    # Public GitHub repository shallow clone
    if github_url is not None:
        normalized_url = _normalize_github_url(github_url)
        repo_name = normalized_url.rsplit("/", 1)[-1].removesuffix(".git")
        workspace_dir = _create_workspace_dir("gh_", session_id, settings)
        try:
            clone_path = (workspace_dir / repo_name).resolve()
            if not clone_path.is_relative_to(workspace_dir.resolve()):
                raise HTTPException(
                    status_code=400,
                    detail="Invalid GitHub repository name.",
                )
            git_env = {
                **os.environ,
                "GIT_TERMINAL_PROMPT": "0",
                "GCM_INTERACTIVE": "never",
            }
            try:
                proc = await asyncio.to_thread(
                    subprocess.run,
                    [
                        "git",
                        "-c",
                        "core.symlinks=false",
                        "clone",
                        "--depth",
                        "1",
                        "--",
                        normalized_url,
                        str(clone_path),
                    ],
                    shell=False,
                    capture_output=True,
                    text=True,
                    timeout=90,
                    check=False,
                    env=git_env,
                )
            except subprocess.TimeoutExpired as exc:
                raise HTTPException(
                    status_code=504,
                    detail="Cloning GitHub repository timed out after 90 seconds.",
                ) from exc

            if proc.returncode != 0:
                reason = (proc.stderr or proc.stdout or "git clone failed").strip()
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to clone GitHub repository: {reason[:240]}",
                )

            file_metadata = await asyncio.to_thread(collect_file_metadata, clone_path)
            try:
                rag_service = (
                    await asyncio.to_thread(
                        indexing_service.build_rag_service,
                        clone_path,
                        persist_dir=vs_dir,
                    )
                    if vs_dir is not None
                    else await asyncio.to_thread(
                        indexing_service.build_rag_service,
                        clone_path,
                    )
                )
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

            session_service.create_session(
                session_id=session_id,
                repository_path=clone_path,
                source="github_url",
                workspace_dir=workspace_dir,
                vectorstore_dir=vs_dir,
            )
            session_service.set_rag_service(
                session_id=session_id,
                rag_service=rag_service,
            )

            return RepositoryUploadResponse(
                status="success",
                source="github_url",
                filename=repo_name,
                repository_path=str(clone_path),
                session_id=session_id,
                file_count=len(file_metadata),
                files=[item.model_dump(mode="json") for item in file_metadata],
                message="GitHub repository cloned and indexed successfully.",
            )
        except Exception:
            shutil.rmtree(workspace_dir, ignore_errors=True)
            if vs_dir is not None:
                shutil.rmtree(vs_dir, ignore_errors=True)
            raise

    # Local path repository (disabled when ALLOW_LOCAL_PATHS=false)
    if repository_path is not None:
        if not settings.allow_local_paths:
            raise HTTPException(
                status_code=403,
                detail="Local filesystem repository loading is disabled on this server.",
            )
        path = Path(repository_path).resolve()
        if not path.exists():
            raise HTTPException(
                status_code=400,
                detail=f"Repository path {repository_path} does not exist.",
            )

        if not path.is_dir():
            raise HTTPException(
                status_code=400,
                detail=f"Repository path {repository_path} is not a directory.",
            )

        file_metadata = await asyncio.to_thread(collect_file_metadata, path)
        try:
            rag_service = (
                await asyncio.to_thread(
                    indexing_service.build_rag_service,
                    path,
                    persist_dir=vs_dir,
                )
                if vs_dir is not None
                else await asyncio.to_thread(
                    indexing_service.build_rag_service,
                    path,
                )
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=str(exc),
            ) from exc
        session_service.create_session(
            session_id=session_id,
            repository_path=path,
            source="local_path",
            vectorstore_dir=vs_dir,
        )
        session_service.set_rag_service(
            session_id=session_id,
            rag_service=rag_service,
        )

        return RepositoryUploadResponse(
            status="success",
            source="local_path",
            repository_path=str(path),
            session_id=session_id,
            file_count=len(file_metadata),
            files=[item.model_dump(mode="json") for item in file_metadata],
            message="Repository loaded successfully.",
        )

    # Zip upload
    if file is not None:
        if not file.filename:
            raise HTTPException(status_code=400, detail="No filename provided.")

        safe_filename = Path(file.filename).name
        if not safe_filename.lower().endswith(".zip"):
            raise HTTPException(status_code=400, detail="File must be a zip file.")

        workspace_dir = _create_workspace_dir("zip_", session_id, settings)

        try:
            # save the uploaded ZIP inside the managed workspace.
            temp_path = workspace_dir / safe_filename
            bytes_written = 0

            with temp_path.open("wb") as temp_file:
                while chunk := await file.read(1024 * 1024):
                    bytes_written += len(chunk)
                    if bytes_written > max_upload_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=(
                                "Uploaded file exceeds maximum allowed size "
                                f"of {settings.max_upload_size_mb} MB."
                            ),
                        )
                    temp_file.write(chunk)

            # Extract repository into the same workspace.
            extraction_path = workspace_dir / "repository"
            try:
                repository_path = extract_repository(
                    zip_path=temp_path,
                    destination=extraction_path,
                    max_extracted_bytes=settings.max_extracted_size_mb * 1024 * 1024,
                    max_entries=settings.max_zip_entries,
                )
            except (FileNotFoundError, ValueError) as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to extract zip file: {str(exc)}",
                ) from exc

            # collect file metadata (discovers supported files once)
            file_metadata = await asyncio.to_thread(collect_file_metadata, repository_path)

            try:
                rag_service = (
                    await asyncio.to_thread(
                        indexing_service.build_rag_service,
                        repository_path,
                        persist_dir=vs_dir,
                    )
                    if vs_dir is not None
                    else await asyncio.to_thread(
                        indexing_service.build_rag_service,
                        repository_path,
                    )
                )
            except ValueError as exc:
                raise HTTPException(
                    status_code=400,
                    detail=str(exc),
                ) from exc

            session_service.create_session(
                session_id=session_id,
                repository_path=repository_path,
                source="zip_file",
                workspace_dir=workspace_dir,
                vectorstore_dir=vs_dir,
            )
            session_service.set_rag_service(
                session_id=session_id,
                rag_service=rag_service,
            )

            return RepositoryUploadResponse(
                status="success",
                source="zip_file",
                filename=safe_filename,
                repository_path=str(repository_path),
                session_id=session_id,
                file_count=len(file_metadata),
                files=[item.model_dump(mode="json") for item in file_metadata],
                message="Repository loaded successfully.",
            )

        except Exception:
            shutil.rmtree(workspace_dir, ignore_errors=True)
            if vs_dir is not None:
                shutil.rmtree(vs_dir, ignore_errors=True)
            raise
