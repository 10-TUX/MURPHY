"""MURPHY - Files API."""

from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.models.api_models import FileContentResponse, FilesResponse
from app.services.repository_service import (
    _is_ignored_filename,
    collect_file_metadata,
    read_file_content,
)
from app.services.session_service import session_service
from app.utils.language_detector import detect_language


router = APIRouter(
    prefix="/api",
    tags=["Files"],
)


@router.get("/files", response_model=FilesResponse)
async def get_files(session_id: str) -> FilesResponse:
    """Return files belonging to a repository session."""

    session = session_service.get_session(session_id)

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found.",
        )

    files = collect_file_metadata(session.repository_path)

    return FilesResponse(
        files=files,
    )


@router.get("/file", response_model=FileContentResponse)
async def get_file_content(session_id: str, path: str) -> FileContentResponse:
    """Return the source content of a single file inside a session repository."""
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found.",
        )

    repo_root = session.repository_path.resolve()
    raw_target = repo_root / path
    if raw_target.is_symlink():
        raise HTTPException(
            status_code=400,
            detail="Invalid file path.",
        )
    target = raw_target.resolve()

    if not target.is_relative_to(repo_root):
        raise HTTPException(
            status_code=400,
            detail="Invalid file path.",
        )

    if _is_ignored_filename(target.name):
        raise HTTPException(
            status_code=403,
            detail="Access to sensitive or ignored files is blocked.",
        )

    if not target.is_file():
        raise HTTPException(
            status_code=404,
            detail="File not found in repository.",
        )

    content = read_file_content(target)
    relative = target.relative_to(repo_root).as_posix()
    line_count = content.count("\n") + (1 if content else 0)

    return FileContentResponse(
        path=relative,
        filename=target.name,
        language=detect_language(relative),
        line_count=line_count,
        content=content,
    )
