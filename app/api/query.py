"""MURPHY - Query API."""

import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from langchain_google_genai.chat_models import ChatGoogleGenerativeAIError

from app.models.api_models import QueryRequest, QueryResponse
from app.services.rag_service import RAGService
from app.services.session_service import session_service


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
        result = session.rag_service.invoke(request.question)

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
    except ChatGoogleGenerativeAIError as exc:
        error_text = str(exc)
        if "API_KEY_INVALID" in error_text or "API key not valid" in error_text:
            raise HTTPException(
                status_code=502,
                detail=(
                    "LLM request failed: invalid GOOGLE_API_KEY. "
                    "Update GOOGLE_API_KEY in .env and restart the backend server."
                ),
            ) from exc
        raise HTTPException(
            status_code=502,
            detail=f"LLM provider error: {error_text}",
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
            for event_type, payload in session.rag_service.stream_invoke(
                request.question
            ):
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
        except ChatGoogleGenerativeAIError as exc:
            error_text = str(exc)
            if "API_KEY_INVALID" in error_text or "API key not valid" in error_text:
                detail = (
                    "LLM request failed: invalid GOOGLE_API_KEY. "
                    "Update GOOGLE_API_KEY in .env and restart the backend server."
                )
            else:
                detail = f"LLM provider error: {error_text}"
            yield _sse_event({"type": "error", "detail": detail})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
