"""MURPHY - Contributor Onboarding Pack API."""

from fastapi import APIRouter, HTTPException

from app.models.api_models import OnboardingPackResponse
from app.services.onboarding_service import OnboardingService
from app.services.session_service import session_service


router = APIRouter(
    prefix="/api",
    tags=["Onboarding"],
)


@router.get("/onboarding", response_model=OnboardingPackResponse)
async def get_onboarding_pack(session_id: str) -> OnboardingPackResponse:
    """Return a static, zero-LLM contributor onboarding pack for a session."""
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found.")

    return OnboardingService().build_pack(
        repository_path=session.repository_path,
        session_id=session_id,
    )
