import os
from pathlib import Path
import stat
from zipfile import ZipFile, BadZipFile
from datetime import datetime
from app.models.file_metadata import FileMetadata

# ── Supported_Extensions ─────────────────────────────

SUPPORTED_EXTENSIONS = {
    ".py",
    ".java",
    ".c",
    ".h",
    ".cpp",
    ".cc",
    ".cxx",
    ".hpp",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".go",
    ".rs",
    ".rb",
    ".php",
    ".cs",
    ".swift",
    ".kt",
    ".kts",
    ".sql",
    ".json",
    ".yaml",
    ".yml",
    ".xml",
    ".html",
    ".css",
    ".scss",
    ".v",
    ".sv",
    ".md",
    ".txt",
}

# Skip generated/lock/minified files and huge vendored amalgamations (e.g. sqlite3.c)
MAX_FILE_SIZE_BYTES = 512 * 1024  # 512 KB
DEFAULT_MAX_EXTRACTED_BYTES = 500 * 1024 * 1024  # 500 MB
DEFAULT_MAX_ZIP_ENTRIES = 10_000

IGNORED_FILENAMES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "composer.lock",
    "cargo.lock",
    # Common credential / secret files that should never be sent to an LLM
    "credentials.json",
    "client_secrets.json",
    "client_secret.json",
    "secrets.json",
    "secrets.yaml",
    "secrets.yml",
    "service-account.json",
    "service_account.json",
    "google-services.json",
    "auth.json",
    ".npmrc",
    ".pypirc",
    "id_rsa",
    "id_ed25519",
}

IGNORED_PREFIXES = (
    "firebase-adminsdk",
    ".env.",
)

IGNORED_SUFFIXES = (
    ".min.js",
    ".min.css",
    ".bundle.js",
    ".chunk.js",
    ".map",
    ".local.json",
    ".local.yaml",
    ".local.yml",
    ".secret.json",
    ".secret.yaml",
    ".secret.yml",
    ".pem",
    ".key",
    ".p12",
    ".pfx",
)


def _is_ignored_filename(filename: str) -> bool:
    lower_name = filename.lower()
    return (
        lower_name in IGNORED_FILENAMES
        or lower_name.startswith(IGNORED_PREFIXES)
        or lower_name.endswith(IGNORED_SUFFIXES)
    )


def _is_zip_symlink(member) -> bool:
    return stat.S_ISLNK((member.external_attr >> 16) & 0o170000)


# ── Main repository service ─────────────────────────────


def extract_repository(
    zip_path: str | Path,
    destination: str | Path,
    *,
    max_extracted_bytes: int = DEFAULT_MAX_EXTRACTED_BYTES,
    max_entries: int = DEFAULT_MAX_ZIP_ENTRIES,
) -> Path:
    """
    Safely extract a zip file to a specified directory.

    Guards against Zip-Slip traversal, symlink entries, and ZIP bombs by
    enforcing entry-count and cumulative uncompressed-byte limits.
    """
    zip_path = Path(zip_path).resolve()
    destination = Path(destination).resolve()

    if not zip_path.is_file():
        raise FileNotFoundError(f"Zip file not found: {zip_path}")
    if zip_path.suffix.lower() != ".zip":
        raise ValueError(f"File is not a zip file: {zip_path}")

    destination.mkdir(parents=True, exist_ok=True)

    try:
        with ZipFile(zip_path, "r") as zip_file:
            members = zip_file.infolist()
            if len(members) > max_entries:
                raise ValueError(
                    f"ZIP archive contains too many entries (limit: {max_entries})."
                )

            total_extracted = 0
            for member in members:
                if _is_zip_symlink(member):
                    continue

                member_path = (destination / member.filename).resolve()
                if not member_path.is_relative_to(destination):
                    raise ValueError(f"Unsafe ZIP entry detected: {member.filename}")

                if member.is_dir():
                    member_path.mkdir(parents=True, exist_ok=True)
                    continue

                if total_extracted + member.file_size > max_extracted_bytes:
                    raise ValueError(
                        "ZIP archive exceeds maximum uncompressed size limit."
                    )

                member_path.parent.mkdir(parents=True, exist_ok=True)
                with zip_file.open(member, "r") as src, member_path.open("wb") as dst:
                    while chunk := src.read(1024 * 1024):
                        total_extracted += len(chunk)
                        if total_extracted > max_extracted_bytes:
                            raise ValueError(
                                "ZIP archive exceeds maximum uncompressed size limit."
                            )
                        dst.write(chunk)
    except BadZipFile as exc:
        raise ValueError("Invalid zip file") from exc

    return destination


def discover_files(repository_path: str | Path) -> list[Path]:
    """
    Discover all files in a directory, excluding unwanted files.
    Returns:
            a list containing the absolute paths of all discovered files.
    """
    repository_path = Path(repository_path).resolve()
    if not repository_path.exists():
        raise FileNotFoundError(f"Repository path not found: {repository_path}")
    if not repository_path.is_dir():
        raise ValueError(f"Repository path is not a directory: {repository_path}")

    # Set for ignored directories
    ignored_directories = {
        "__pycache__",
        ".git",
        "node_modules",
        ".venv",
        "venv",
        "env",
        "dist",
        "build",
        ".next",
        "coverage",
        ".pytest_cache",
        ".mypy_cache",
        ".ruff_cache",
        ".vscode",
        ".idea",
        ".env",
        "uploads",
        "vectorstore",
    }
    discovered_files = []

    # Prune ignored directories and symlinks during traversal.
    for root, dirnames, filenames in os.walk(repository_path, followlinks=False):
        root_path = Path(root)
        dirnames[:] = [
            d
            for d in dirnames
            if d not in ignored_directories and not (root_path / d).is_symlink()
        ]
        for filename in filenames:
            if _is_ignored_filename(filename):
                continue
            path = root_path / filename
            if path.is_symlink():
                continue
            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue
            try:
                resolved = path.resolve()
                if not resolved.is_relative_to(repository_path):
                    continue
                if resolved.stat().st_size > MAX_FILE_SIZE_BYTES:
                    continue
            except OSError:
                continue
            discovered_files.append(path)
    return discovered_files


def collect_file_metadata(
    repository_path: str | Path,
) -> list[FileMetadata]:
    """Discover supported files and collect metadata for each file"""

    repository_path = Path(repository_path).resolve()

    files = discover_files(repository_path)

    metadata = []

    for file_path in files:
        stat = file_path.stat()
        metadata.append(
            FileMetadata(
                filename=file_path.name,
                relative_path=str(file_path.relative_to(repository_path)),
                absolute_path=str(file_path),
                extension=file_path.suffix.lower(),
                size_bytes=stat.st_size,
                last_modified=datetime.fromtimestamp(stat.st_mtime),
            )
        )

    return metadata


def read_file_content(file_path: str | Path) -> str:
    """
    Read the content of a file.
    UTF-8 is attempted first. If decoding fails, fall back to UTF-8 with replacement characters
    """
    file_path = Path(file_path).resolve()

    if not file_path.is_file():
        raise FileNotFoundError(f"File not found: {file_path}")
    try:
        return file_path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return file_path.read_text(encoding="utf-8", errors="replace")
