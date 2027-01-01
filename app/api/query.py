"""MURPHY - Query API."""

import json
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from langchain_core.documents import Document

from app.core.config import get_settings
from app.models.api_models import QueryRequest, QueryResponse
from app.services.rag_service import RAGService
from app.services.repository_service import _is_ignored_filename, read_file_content
from app.services.session_service import session_service


_MAX_ATTACHED_FILES = 6
_MAX_ATTACHED_CHARS = 12000


def _load_attached_documents(
    repository_path: Path,
    attached_files: list[str],
) -> list[Document]:
    """Safely load user-attached repository files as high-priority RAG documents."""
    if not attached_files:
        return []

    repo_root = repository_path.resolve()
    docs: list[Document] = []
    seen: set[str] = set()

    for raw_path in attached_files[:_MAX_ATTACHED_FILES]:
        cleaned = raw_path.replace("\\", "/").strip()
        if not cleaned or cleaned in seen:
            continue
        raw_target = repo_root / cleaned
        if raw_target.is_symlink():
            continue
        target = raw_target.resolve()
        if (
            not target.is_relative_to(repo_root)
            or not target.is_file()
            or _is_ignored_filename(target.name)
        ):
            continue
        try:
            content = read_file_content(target)
        except OSError:
            continue
        if len(content) > _MAX_ATTACHED_CHARS:
            cut = content.rfind("\n", 0, _MAX_ATTACHED_CHARS)
            content = content[:cut] if cut > 0 else content[:_MAX_ATTACHED_CHARS]
        rel = target.relative_to(repo_root).as_posix()
        seen.add(rel)
        end_line = max(1, content.count("\n") + (0 if content.endswith("\n") else 1))
        docs.append(
            Document(
                page_content=content,
                metadata={
                    "source": rel,
                    "start_line": 1,
                    "end_line": end_line,
                    "attached": True,
                },
            )
        )

    return docs


router = APIRouter(
    prefix="/api",
    tags=["Query"],
)


def set_rag_service(
    session_id: str,
    rag_service: RAGService,
) -> None:
    """Attach a RAG service to a repository session."""
    session_service.set_rag_service(
        session_id,
        rag_service,
    )


@router.post("/query", response_model=QueryResponse)
async def query(
    request: QueryRequest,
    session_id: str,
) -> QueryResponse:
    """Answer a question using the MURPHY RAG service for a session."""

    session = session_service.get_session(session_id)

    if session is None:
        raise HTTPException(
            status_code=404,
            detail=f"Session not found.",
        )
    if session.rag_service is None:
        raise HTTPException(
            status_code=503,
            detail="RAG service is not initialized for this session.",
        )
    try:
        attached_docs = _load_attached_documents(
            session.repository_path,
            request.attached_files,
        )
        result = (
            session.rag_service.invoke(request.question, extra_docs=attached_docs)
            if attached_docs
            else session.rag_service.invoke(request.question)
        )

        sources = []

        for document in result.documents:
            metadata = document.metadata

            sources.append(
                {
                    "source": metadata.get("source", "unknown"),
                    "start_line": metadata.get("start_line"),
                    "end_line": metadata.get("end_line"),
                }
            )

        return QueryResponse(
            answer=result.answer,
            sources=sources,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        error_text = str(exc)
        if "API_KEY_INVALID" in error_text or "API key not valid" in error_text:
            raise HTTPException(
                status_code=502,
                detail=(
                    "LLM request failed: invalid GOOGLE_API_KEY. "
                    "Update GOOGLE_API_KEY in .env and restart the backend server."
                ),
            ) from exc
        detail = (
            f"LLM provider error: {error_text}"
            if get_settings().debug
            else "LLM provider error."
        )
        raise HTTPException(
            status_code=502,
            detail=detail,
        ) from exc


def _format_sources(documents) -> list[dict]:
    sources = []
    for document in documents:
        metadata = document.metadata
        sources.append(
            {
                "source": metadata.get("source", "unknown"),
                "start_line": metadata.get("start_line"),
                "end_line": metadata.get("end_line"),
            }
        )
    return sources


def _sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


@router.post("/query/stream")
async def query_stream(
    request: QueryRequest,
    session_id: str,
) -> StreamingResponse:
    """Stream RAG answer tokens and citations over Server-Sent Events (SSE)."""
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    if session.rag_service is None:
        raise HTTPException(
            status_code=503,
            detail="RAG service is not initialized for this session.",
        )

    def event_generator():
        try:
            attached_docs = _load_attached_documents(
                session.repository_path,
                request.attached_files,
            )
            stream = (
                session.rag_service.stream_invoke(
                    request.question,
                    extra_docs=attached_docs,
                )
                if attached_docs
                else session.rag_service.stream_invoke(request.question)
            )
            for event_type, payload in stream:
                if event_type == "sources":
                    yield _sse_event(
                        {"type": "sources", "sources": _format_sources(payload)}
                    )
                elif event_type == "token":
                    yield _sse_event({"type": "token", "text": payload})
                elif event_type == "done":
                    yield _sse_event({"type": "done"})
        except ValueError as exc:
            yield _sse_event({"type": "error", "detail": str(exc)})
        except Exception as exc:
            error_text = str(exc)
            if "API_KEY_INVALID" in error_text or "API key not valid" in error_text:
                detail = (
                    "LLM request failed: invalid GOOGLE_API_KEY. "
                    "Update GOOGLE_API_KEY in .env and restart the backend server."
                )
            else:
                detail = (
                    f"LLM provider error: {error_text}"
                    if get_settings().debug
                    else "LLM provider error."
                )
            yield _sse_event({"type": "error", "detail": detail})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
