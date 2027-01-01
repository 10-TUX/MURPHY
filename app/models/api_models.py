"""MURPHY API request and response models."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.models.file_metadata import FileMetadata


# ─────────────────────────────────────────────
# Repository
# ─────────────────────────────────────────────


class RepositoryUploadResponse(BaseModel):
    """Response returned after a repository is loaded."""

    status: str
    source: str
    repository_path: str
    message: str
    session_id: str
    filename: str | None = None
    file_count: int | None = None
    files: list[FileMetadata] = Field(default_factory=list)


# ─────────────────────────────────────────────
# Query / RAG
# ─────────────────────────────────────────────


class QueryRequest(BaseModel):
    """Request containing a user's question."""

    question: str = Field(min_length=1)
    attached_files: list[str] = Field(default_factory=list)


class SourceReference(BaseModel):
    """Reference to a source used to answer a question."""

    source: str
    start_line: int | None = None
    end_line: int | None = None


class QueryResponse(BaseModel):
    """Response returned by the RAG query endpoint."""

    answer: str
    sources: list[SourceReference] = Field(default_factory=list)


# ─────────────────────────────────────────────
# Status
# ─────────────────────────────────────────────


class StatusResponse(BaseModel):
    """Current repository indexing status."""

    status: str
    message: str | None = None


# ─────────────────────────────────────────────
# Files
# ─────────────────────────────────────────────


class FilesResponse(BaseModel):
    """List of files indexed for the current repository."""

    files: list[FileMetadata] = Field(default_factory=list)


class FileContentResponse(BaseModel):
    """Source content of a single file in a repository session."""

    path: str
    filename: str
    language: str
    line_count: int
    content: str


# ─────────────────────────────────────────────
# Conversation history
# ─────────────────────────────────────────────


class HistoryMessage(BaseModel):
    """Single message in a conversation."""

    role: str
    content: str
    timestamp: datetime | None = None


class HistoryResponse(BaseModel):
    """Conversation history for a session."""

    messages: list[HistoryMessage] = Field(default_factory=list)


# ─────────────────────────────────────────────
# Sessions
# ─────────────────────────────────────────────


class SessionSummary(BaseModel):
    """Summary metadata for an active repository session."""

    session_id: str
    source: str
    repository_name: str
    ready: bool


class SessionsResponse(BaseModel):
    """List of active repository sessions."""

    sessions: list[SessionSummary] = Field(default_factory=list)


class DeleteSessionResponse(BaseModel):
    """Response returned after deleting a session."""

    status: str
    session_id: str
    message: str


# ─────────────────────────────────────────────
# Architecture flow diagram
# ─────────────────────────────────────────────


class DiagramGroup(BaseModel):
    """Logical layer/cluster grouping related repository modules."""

    id: str
    label: str
    description: str


class DiagramNode(BaseModel):
    """Single module or external actor node in the architecture diagram."""

    id: str
    label: str
    file: str
    path: str
    group: str
    kind: str = "module"
    language: str
    summary: str
    line_count: int = 0
    functions: list[str] = Field(default_factory=list)
    classes: list[str] = Field(default_factory=list)


class DiagramEdge(BaseModel):
    """Directed relationship between two diagram nodes."""

    id: str
    source: str
    target: str
    label: str
    style: str = "solid"


class ArchitectureDiagramResponse(BaseModel):
    """Static architecture flow graph for a repository session."""

    session_id: str
    repository_name: str
    total_files: int
    included_nodes: int
    truncated: bool = False
    groups: list[DiagramGroup] = Field(default_factory=list)
    nodes: list[DiagramNode] = Field(default_factory=list)
    edges: list[DiagramEdge] = Field(default_factory=list)


# ─────────────────────────────────────────────
# Open-source contributor onboarding pack
# ─────────────────────────────────────────────


class OnboardingCommand(BaseModel):
    """Extracted setup, build, test, or lint command."""

    category: str
    label: str
    command: str
    source: str


class StarterFile(BaseModel):
    """Recommended file for a new contributor to read first."""

    path: str
    reason: str


class OnboardingPackResponse(BaseModel):
    """Zero-LLM contributor onboarding summary for a repository."""

    session_id: str
    repository_name: str
    summary: str
    tech_stack: list[str] = Field(default_factory=list)
    commands: list[OnboardingCommand] = Field(default_factory=list)
    contributing_notes: list[str] = Field(default_factory=list)
    starter_files: list[StarterFile] = Field(default_factory=list)
    ci_workflows: list[str] = Field(default_factory=list)
    docs_found: list[str] = Field(default_factory=list)


# ─────────────────────────────────────────────
# GitHub Issue → Fix Plan
# ─────────────────────────────────────────────


class IssuePlanRequest(BaseModel):
    """Request describing an issue URL or pasted problem statement."""

    issue_url: str | None = None
    issue_text: str | None = None


class IssuePlanResponse(BaseModel):
    """Grounded step-by-step PR plan for resolving an issue."""

    title: str
    issue_source: str
    plan_markdown: str
    candidate_files: list[SourceReference] = Field(default_factory=list)
    related_tests: list[str] = Field(default_factory=list)


class GitHubIssueSummary(BaseModel):
    """Compact summary of an open public GitHub issue for contributors."""

    number: int
    title: str
    url: str
    labels: list[str] = Field(default_factory=list)
    comments: int = 0
    author: str = "user"
    created_at: str = ""


class GoodFirstIssuesResponse(BaseModel):
    """Discovered beginner-friendly open issues for a GitHub repository."""

    repository: str
    source_url: str
    used_fallback_labels: bool = False
    issues: list[GitHubIssueSummary] = Field(default_factory=list)


# ─────────────────────────────────────────────
# GitHub PR / Diff Review
# ─────────────────────────────────────────────


class PRReviewRequest(BaseModel):
    """Request containing a public GitHub PR URL or pasted git diff."""

    pr_url: str | None = None
    diff_text: str | None = None


class PRReviewResponse(BaseModel):
    """Structured code review of a PR or diff."""

    title: str
    source: str
    review_markdown: str
    changed_files: list[str] = Field(default_factory=list)
    missing_tests: list[str] = Field(default_factory=list)
