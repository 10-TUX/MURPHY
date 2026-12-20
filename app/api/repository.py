from pathlib import Path
from tempfile import TemporaryDirectory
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
    try:
        rag_service = indexing_service.build_rag_service(demo_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    session_service.create_session(
        session_id=session_id,
        repository_path=demo_path,
        source="demo",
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


@router.post("/upload", status_code=201)
async def upload_repo(
    file: UploadFile | None = File(default=None),
    repository_path: str | None = Form(default=None),
) -> RepositoryUploadResponse:
    """
    Upload a zip file or provide a local path to a repository.
    """

    if not file and not repository_path:
        raise HTTPException(
            status_code=400,
            detail="Either a file or a repository path must be provided.",
        )

    if file and repository_path:
        raise HTTPException(
            status_code=400,
            detail="Provide either a file or a repository path, not both.",
        )

    # Generate session id
    session_id = str(uuid4())
    indexing_service = RepositoryIndexingService()
    max_upload_bytes = get_settings().max_upload_size_mb * 1024 * 1024

    # Local path repository
    if repository_path is not None:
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

        file_metadata = collect_file_metadata(path)
        try:
            rag_service = indexing_service.build_rag_service(path)
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=str(exc),
            ) from exc
        session_service.create_session(
            session_id=session_id,
            repository_path=path,
            source="local_path",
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

        workspace = TemporaryDirectory(prefix="murphy_repo_")

        try:
            workspace_path = Path(workspace.name)
            # save the uploaded ZIP inside the temporary workspace.
            temp_path = workspace_path / safe_filename
            bytes_written = 0

            with temp_path.open("wb") as temp_file:
                while chunk := await file.read(1024 * 1024):
                    bytes_written += len(chunk)
                    if bytes_written > max_upload_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=(
                                "Uploaded file exceeds maximum allowed size "
                                f"of {get_settings().max_upload_size_mb} MB."
                            ),
                        )
                    temp_file.write(chunk)

            # Extract repository into the same workspace.
            extraction_path = workspace_path / "repository"
            try:
                repository_path = extract_repository(
                    zip_path=temp_path,
                    destination=extraction_path,
                )
            except (FileNotFoundError, ValueError) as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to extract zip file: {str(exc)}",
                ) from exc

            # collect file metadata (discovers supported files once)
            file_metadata = collect_file_metadata(repository_path)

            try:
                rag_service = indexing_service.build_rag_service(repository_path)
            except ValueError as exc:
                raise HTTPException(
                    status_code=400,
                    detail=str(exc),
                ) from exc

            session_service.create_session(
                session_id=session_id,
                repository_path=repository_path,
                source="zip_file",
                workspace=workspace,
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
            workspace.cleanup()
            raise
