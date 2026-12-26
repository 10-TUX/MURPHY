"""
MURPHY — Main Application Entry Point

Run with:
    uvicorn main:app --reload --port 8000
"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.repository import router as repository_router
from app.api.query import router as query_router
from app.api.status import router as status_router
from app.api.files import router as files_router
from app.api.history import router as history_router
from app.api.session import router as session_router
from app.api.architecture import router as architecture_router
from app.api.onboarding import router as onboarding_router
from app.api.issue_plan import router as issue_plan_router
from app.api.pr_review import router as pr_review_router
from app.services.repository_indexing_service import RepositoryIndexingService
from app.services.session_service import session_service
from app import __version__, __app_name__
from app.core.config import get_settings

# ── Initialise settings ─────────────────────────────────
settings = get_settings()

# ── Lifespan Event ──────────────────────────────────────
@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Run once when the application starts."""
    print(f"\n🧠 {__app_name__} v{__version__} is starting up...")
    print(f"   Environment : {settings.app_env}")
    print(f"   Debug       : {settings.debug}")
    print(f"   Embedding   : {settings.embedding_provider}")
    print(f"   Vectorstore : {settings.vectorstore_path}")
    if settings.persist_sessions:
        registry_path = Path(settings.vectorstore_path) / "sessions" / "registry.json"
        session_service.enable_persistence(registry_path)
        restored = session_service.restore_from_registry(
            lambda vs_dir, repo_path: RepositoryIndexingService().load_rag_service(
                vs_dir,
                repository_path=repo_path,
            )
        )
        print(f"   Restored    : {restored} persisted session(s)")
    print()
    yield


# ── Create FastAPI application ──────────────────────────
app = FastAPI(
    title=__app_name__,
    description=(
        "An intelligent AI-powered assistant that helps developers "
        "understand, navigate, and analyze software projects using "
        "Large Language Models (LLMs) and Retrieval-Augmented Generation (RAG)."
    ),
    version=__version__,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)
app.include_router(repository_router)
app.include_router(query_router)
app.include_router(status_router)
app.include_router(files_router)
app.include_router(history_router)
app.include_router(session_router)
app.include_router(architecture_router)
app.include_router(onboarding_router)
app.include_router(issue_plan_router)
app.include_router(pr_review_router)

# ── CORS Middleware ─────────────────────────────────────
# Allow React + Vite frontend (and dev tools) to communicate with the API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Root / Health Check ─────────────────────────────────
@app.get("/", tags=["Health"])
async def root():
    """Health check endpoint."""
    return {
        "application": __app_name__,
        "version": __version__,
        "status": "running",
        "environment": settings.app_env,
    }


# ── CLI entry point ────────────────────────────────────
if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.debug,
    )
