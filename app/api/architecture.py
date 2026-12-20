"""MURPHY - Architecture Flow Diagram API."""

from fastapi import APIRouter, HTTPException, Query

from app.models.api_models import ArchitectureDiagramResponse
from app.services.architecture_service import ArchitectureService
from app.services.session_service import session_service


router = APIRouter(
    prefix="/api",
    tags=["Architecture"],
)

architecture_service = ArchitectureService()


@router.get("/architecture", response_model=ArchitectureDiagramResponse)
async def get_architecture(
    session_id: str,
    include_tests: bool = False,
    max_nodes: int = Query(default=36, ge=4, le=80),
) -> ArchitectureDiagramResponse:
    """Build and return a static architecture flow diagram for a session."""
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found.",
        )

    return architecture_service.build_diagram(
        repository_path=session.repository_path,
        session_id=session_id,
        include_tests=include_tests,
        max_nodes=max_nodes,
    )
