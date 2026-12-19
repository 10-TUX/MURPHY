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
