/** Mirrors app/models/file_metadata.py:FileMetadata */
export interface FileMetadata {
  filename: string;
  relative_path: string;
  absolute_path: string;
  extension: string;
  size_bytes: number;
  last_modified: string;
}

/** Mirrors app/models/api_models.py:RepositoryUploadResponse */
export interface RepositoryUploadResponse {
  status: string;
  source: string;
  repository_path: string;
  message: string;
  session_id: string;
  filename?: string | null;
  file_count?: number | null;
  files: FileMetadata[];
}

/** Mirrors app/models/api_models.py:SourceReference */
export interface SourceReference {
  source: string;
  start_line?: number | null;
  end_line?: number | null;
}

/** Mirrors app/models/api_models.py:QueryRequest */
export interface QueryRequest {
  question: string;
}

/** Mirrors app/models/api_models.py:QueryResponse */
export interface QueryResponse {
  answer: string;
  sources: SourceReference[];
}

/** Mirrors app/models/api_models.py:StatusResponse */
export interface StatusResponse {
  status: string;
  message?: string | null;
}

/** Mirrors app/models/api_models.py:FilesResponse */
export interface FilesResponse {
  files: FileMetadata[];
}

/** Mirrors app/models/api_models.py:FileContentResponse */
export interface FileContentResponse {
  path: string;
  filename: string;
  language: string;
  line_count: number;
  content: string;
}

/** Mirrors app/models/api_models.py:HistoryMessage */
export interface HistoryMessage {
  role: string;
  content: string;
  timestamp?: string | null;
}

/** Mirrors app/models/api_models.py:HistoryResponse */
export interface HistoryResponse {
  messages: HistoryMessage[];
}

/** Mirrors app/models/api_models.py:SessionSummary */
export interface SessionSummary {
  session_id: string;
  source: string;
  repository_name: string;
  ready: boolean;
}

/** Mirrors app/models/api_models.py:SessionsResponse */
export interface SessionsResponse {
  sessions: SessionSummary[];
}

/** Mirrors app/models/api_models.py:DeleteSessionResponse */
export interface DeleteSessionResponse {
  status: string;
  session_id: string;
  message: string;
}

/** Mirrors app/models/api_models.py:DiagramGroup */
export interface DiagramGroup {
  id: string;
  label: string;
  description: string;
}

/** Mirrors app/models/api_models.py:DiagramNode */
export interface DiagramNode {
  id: string;
  label: string;
  file: string;
  path: string;
  group: string;
  kind: string;
  language: string;
  summary: string;
  line_count: number;
  functions: string[];
  classes: string[];
}

/** Mirrors app/models/api_models.py:DiagramEdge */
export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  style: string;
}

/** Mirrors app/models/api_models.py:ArchitectureDiagramResponse */
export interface ArchitectureDiagramResponse {
  session_id: string;
  repository_name: string;
  total_files: number;
  included_nodes: number;
  truncated: boolean;
  groups: DiagramGroup[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

/** Mirrors app/models/api_models.py:OnboardingCommand */
export interface OnboardingCommand {
  category: string;
  label: string;
  command: string;
  source: string;
}

/** Mirrors app/models/api_models.py:StarterFile */
export interface StarterFile {
  path: string;
  reason: string;
}

/** Mirrors app/models/api_models.py:OnboardingPackResponse */
export interface OnboardingPackResponse {
  session_id: string;
  repository_name: string;
  summary: string;
  tech_stack: string[];
  commands: OnboardingCommand[];
  contributing_notes: string[];
  starter_files: StarterFile[];
  ci_workflows: string[];
  docs_found: string[];
}

/** Mirrors app/models/api_models.py:IssuePlanRequest */
export interface IssuePlanRequest {
  issue_url?: string;
  issue_text?: string;
}

/** Mirrors app/models/api_models.py:IssuePlanResponse */
export interface IssuePlanResponse {
  title: string;
  issue_source: string;
  plan_markdown: string;
  candidate_files: SourceReference[];
  related_tests: string[];
}

/** Mirrors app/models/api_models.py:GitHubIssueSummary */
export interface GitHubIssueSummary {
  number: number;
  title: string;
  url: string;
  labels: string[];
  comments: number;
  author: string;
  created_at: string;
}

/** Mirrors app/models/api_models.py:GoodFirstIssuesResponse */
export interface GoodFirstIssuesResponse {
  repository: string;
  source_url: string;
  used_fallback_labels: boolean;
  issues: GitHubIssueSummary[];
}

/** Mirrors app/models/api_models.py:PRReviewRequest */
export interface PRReviewRequest {
  pr_url?: string;
  diff_text?: string;
}

/** Mirrors app/models/api_models.py:PRReviewResponse */
export interface PRReviewResponse {
  title: string;
  source: string;
  review_markdown: string;
  changed_files: string[];
  missing_tests: string[];
}
