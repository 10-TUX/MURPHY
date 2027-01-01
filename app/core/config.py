"""
MURPHY — Application Configuration

Loads environment variables using python-dotenv and exposes them
as a validated Pydantic Settings object used throughout the app.
"""

from pathlib import Path
from functools import lru_cache

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# ── Load .env file ──────────────────────────────────────
# Resolve from project root regardless of where the app is launched from.
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
load_dotenv(dotenv_path=_env_path)


class Settings(BaseSettings):
    """Centralised application configuration.

    Values are read from environment variables (or .env file).
    """

    # ── Google Gemini ───────────────────────────────────
    google_api_key: str = Field(
        default="",
        description="Google Gemini API key",
    )

    gemini_model: str = Field(
        default="gemini-3.5-flash-lite",
        description="Gemini model used for RAG generation",
    )

    gemini_temperature: float = Field(
        default=0.2, description="Temperature used for Gemini generation"
    )

    # ── Application ─────────────────────────────────────
    app_name: str = Field(default="MURPHY")
    app_env: str = Field(default="development")
    debug: bool = Field(default=True)

    # ── Embedding Provider ──────────────────────────────
    embedding_provider: str = Field(
        default="gemini",
        description="'gemini' or 'huggingface'",
    )

    embedding_model: str = Field(
        default="gemini-embedding-001",
        description="Embedding model name",
    )

    embedding_dimension: int = Field(
        default=1536,
        description="Embedding Vector's Dimensions",
    )

    huggingface_embedding_model: str = Field(
        default="sentence-transformers/all-MiniLM-L6-v2",
        description="Fallback Huggingface embedding model name",
    )

    # ── RAG Retrieval ───────────────────────────────────
    rag_top_k: int = Field(
        default=8,
        description="Default number of chunks retrieved for focused queries",
    )

    rag_broad_top_k: int = Field(
        default=14,
        description="Number of chunks retrieved for broad overview / how-it-works queries",
    )

    # ── FAISS / Vector Store ────────────────────────────
    vectorstore_path: str = Field(default="./vectorstore")
    persist_sessions: bool = Field(
        default=True,
        description="Persist session metadata and FAISS indexes across server restarts",
    )

    # ── Security & Access Control ───────────────────────
    allow_local_paths: bool = Field(
        default=True,
        description="Allow loading repositories from local server filesystem paths (disable in shared/public deployments)",
    )

    allowed_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        description="Comma-separated list of allowed CORS origins",
    )

    murphy_api_token: str = Field(
        default="",
        description="Optional bearer/X-API-Key token required for /api/* routes when set",
    )

    rate_limit_enabled: bool = Field(
        default=True,
        description="Enable per-IP sliding-window rate limiting on /api/* routes",
    )

    rate_limit_upload_per_min: int = Field(default=10)
    rate_limit_llm_per_min: int = Field(default=30)
    rate_limit_default_per_min: int = Field(default=120)

    # ── Upload Settings ─────────────────────────────────
    upload_dir: str = Field(default="./uploads")
    max_upload_size_mb: int = Field(default=100)
    max_extracted_size_mb: int = Field(default=500)
    max_zip_entries: int = Field(default=10000)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )


@lru_cache()
def get_settings() -> Settings:
    """Return a cached Settings instance (singleton)."""
    return Settings()
