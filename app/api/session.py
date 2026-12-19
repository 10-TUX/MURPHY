"""MURPHY - Session API."""

from fastapi import APIRouter, HTTPException

from app.models.api_models import (
    DeleteSessionResponse,
    SessionSummary,
    SessionsResponse,
)
from app.services.session_service import session_service


router = APIRouter(
    prefix="/api",
    tags=["Sessions"],
)


@router.get("/sessions", response_model=SessionsResponse)
async def list_sessions() -> SessionsResponse:
    """Return summaries of all active repository sessions."""
    summaries = [
        SessionSummary(
            session_id=session.session_id,
            source=session.source,
            repository_name=session.repository_path.name or str(session.repository_path),
            ready=session.rag_service is not None,
        )
        for session in session_service.list_sessions()
    ]
    return SessionsResponse(sessions=summaries)


@router.delete("/session", response_model=DeleteSessionResponse)
async def delete_session(session_id: str) -> DeleteSessionResponse:
    """Remove an active repository session and clean up its temporary workspace."""
    if not session_service.has_session(session_id):
        raise HTTPException(
            status_code=404,
            detail="Session not found.",
        )

    session_service.remove_session(session_id)
    return DeleteSessionResponse(
        status="deleted",
        session_id=session_id,
        message="Session removed and workspace cleaned up.",
    )
