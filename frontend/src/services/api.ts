import type {
  ArchitectureDiagramResponse,
  DeleteSessionResponse,
  FileContentResponse,
  FilesResponse,
  HistoryResponse,
  QueryResponse,
  RepositoryUploadResponse,
  SessionsResponse,
  StatusResponse,
} from "../types";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const error = (await response.json()) as { detail?: string };
    return error.detail ?? fallback;
  } catch {
    return fallback;
  }
}

export async function uploadRepository(
  file: File,
): Promise<RepositoryUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/repo/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Upload failed (${response.status}).`),
    );
  }

  return response.json() as Promise<RepositoryUploadResponse>;
}

export async function uploadLocalRepository(
  repositoryPath: string,
): Promise<RepositoryUploadResponse> {
  const formData = new FormData();
  formData.append("repository_path", repositoryPath.trim());

  const response = await fetch(`${API_BASE_URL}/api/repo/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Load failed (${response.status}).`),
    );
  }

  return response.json() as Promise<RepositoryUploadResponse>;
}

export async function loadDemoRepository(): Promise<RepositoryUploadResponse> {
  const response = await fetch(`${API_BASE_URL}/api/repo/demo`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Demo load failed (${response.status}).`),
    );
  }

  return response.json() as Promise<RepositoryUploadResponse>;
}

export async function uploadGithubRepository(
  githubUrl: string,
): Promise<RepositoryUploadResponse> {
  const formData = new FormData();
  formData.append("github_url", githubUrl.trim());

  const response = await fetch(`${API_BASE_URL}/api/repo/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Clone failed (${response.status}).`),
    );
  }

  return response.json() as Promise<RepositoryUploadResponse>;
}

export async function getStatus(sessionId?: string): Promise<StatusResponse> {
  const query = sessionId
    ? `?session_id=${encodeURIComponent(sessionId)}`
    : "";
  const response = await fetch(`${API_BASE_URL}/api/status${query}`);

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Status check failed (${response.status}).`),
    );
  }

  return response.json() as Promise<StatusResponse>;
}

export async function getFiles(sessionId: string): Promise<FilesResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/files?session_id=${encodeURIComponent(sessionId)}`,
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to load files (${response.status}).`),
    );
  }

  return response.json() as Promise<FilesResponse>;
}

export async function getFileContent(
  sessionId: string,
  path: string,
): Promise<FileContentResponse> {
  const params = new URLSearchParams({
    session_id: sessionId,
    path,
  });
  const response = await fetch(`${API_BASE_URL}/api/file?${params}`);

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to load file (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<FileContentResponse>;
}

export async function getHistory(sessionId: string): Promise<HistoryResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/history?session_id=${encodeURIComponent(sessionId)}`,
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to load history (${response.status}).`),
    );
  }

  return response.json() as Promise<HistoryResponse>;
}

export async function queryRepository(
  sessionId: string,
  question: string,
): Promise<QueryResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/query?session_id=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ question }),
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Query failed (${response.status}).`),
    );
  }

  return response.json() as Promise<QueryResponse>;
}

export async function listSessions(): Promise<SessionsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sessions`);

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to list sessions (${response.status}).`),
    );
  }

  return response.json() as Promise<SessionsResponse>;
}

export async function deleteSession(
  sessionId: string,
): Promise<DeleteSessionResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/session?session_id=${encodeURIComponent(sessionId)}`,
    { method: "DELETE" },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to delete session (${response.status}).`),
    );
  }

  return response.json() as Promise<DeleteSessionResponse>;
}

export async function getArchitecture(
  sessionId: string,
  includeTests = false,
): Promise<ArchitectureDiagramResponse> {
  const params = new URLSearchParams({
    session_id: sessionId,
    include_tests: String(includeTests),
  });
  const response = await fetch(`${API_BASE_URL}/api/architecture?${params}`);

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to load architecture diagram (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<ArchitectureDiagramResponse>;
}
