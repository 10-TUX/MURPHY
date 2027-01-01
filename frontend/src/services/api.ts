import type {
  ArchitectureDiagramResponse,
  DeleteSessionResponse,
  FileContentResponse,
  FilesResponse,
  GoodFirstIssuesResponse,
  HistoryResponse,
  IssuePlanRequest,
  IssuePlanResponse,
  OnboardingPackResponse,
  PRReviewRequest,
  PRReviewResponse,
  QueryResponse,
  RepositoryUploadResponse,
  SessionsResponse,
  SourceReference,
  StatusResponse,
} from "../types";

const DEFAULT_API_BASE_URL =
  typeof window !== "undefined" && window.location.hostname
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : "http://localhost:8000";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

const API_TOKEN = (import.meta.env.VITE_API_TOKEN ?? "").trim();

function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!API_TOKEN) {
    return fetch(url, init);
  }
  const headers = new Headers(init.headers);
  if (!headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${API_TOKEN}`);
  }
  return fetch(url, { ...init, headers });
}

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

  const response = await apiFetch(`${API_BASE_URL}/api/repo/upload`, {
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

  const response = await apiFetch(`${API_BASE_URL}/api/repo/upload`, {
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
  const response = await apiFetch(`${API_BASE_URL}/api/repo/demo`, {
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

  const response = await apiFetch(`${API_BASE_URL}/api/repo/upload`, {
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
  const response = await apiFetch(`${API_BASE_URL}/api/status${query}`);

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Status check failed (${response.status}).`),
    );
  }

  return response.json() as Promise<StatusResponse>;
}

export async function getFiles(sessionId: string): Promise<FilesResponse> {
  const response = await apiFetch(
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
  const response = await apiFetch(`${API_BASE_URL}/api/file?${params}`);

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
  const response = await apiFetch(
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
  attachedFiles?: string[],
): Promise<QueryResponse> {
  const response = await apiFetch(
    `${API_BASE_URL}/api/query?session_id=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
        ...(attachedFiles && attachedFiles.length > 0
          ? { attached_files: attachedFiles }
          : {}),
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Query failed (${response.status}).`),
    );
  }

  return response.json() as Promise<QueryResponse>;
}

export interface StreamQueryHandlers {
  onSources?: (sources: SourceReference[]) => void;
  onToken?: (text: string) => void;
  onDone?: () => void;
}

export async function streamQueryRepository(
  sessionId: string,
  question: string,
  handlers: StreamQueryHandlers,
  attachedFiles?: string[],
): Promise<void> {
  const response = await apiFetch(
    `${API_BASE_URL}/api/query/stream?session_id=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
        ...(attachedFiles && attachedFiles.length > 0
          ? { attached_files: attachedFiles }
          : {}),
      }),
    },
  );

  if (!response.ok || !response.body) {
    throw new Error(
      await parseErrorMessage(response, `Query failed (${response.status}).`),
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const line = part
        .split("\n")
        .find((entry) => entry.startsWith("data: "));
      if (!line) continue;

      const event = JSON.parse(line.slice(6)) as
        | { type: "sources"; sources: SourceReference[] }
        | { type: "token"; text: string }
        | { type: "done" }
        | { type: "error"; detail: string };

      if (event.type === "sources") {
        handlers.onSources?.(event.sources);
      } else if (event.type === "token") {
        handlers.onToken?.(event.text);
      } else if (event.type === "error") {
        throw new Error(event.detail);
      } else if (event.type === "done") {
        handlers.onDone?.();
      }
    }
  }
}

export async function listSessions(): Promise<SessionsResponse> {
  const response = await apiFetch(`${API_BASE_URL}/api/sessions`);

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
  const response = await apiFetch(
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
  const response = await apiFetch(`${API_BASE_URL}/api/architecture?${params}`);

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

export async function getOnboardingPack(
  sessionId: string,
): Promise<OnboardingPackResponse> {
  const response = await apiFetch(
    `${API_BASE_URL}/api/onboarding?session_id=${encodeURIComponent(sessionId)}`,
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to load onboarding pack (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<OnboardingPackResponse>;
}

export async function getGoodFirstIssues(
  sessionId: string,
  repoUrl?: string,
): Promise<GoodFirstIssuesResponse> {
  const params = new URLSearchParams({ session_id: sessionId });
  if (repoUrl && repoUrl.trim()) {
    params.set("repo_url", repoUrl.trim());
  }
  const response = await apiFetch(
    `${API_BASE_URL}/api/good-first-issues?${params}`,
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to load good first issues (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<GoodFirstIssuesResponse>;
}

export async function planIssue(
  sessionId: string,
  payload: IssuePlanRequest,
): Promise<IssuePlanResponse> {
  const response = await apiFetch(
    `${API_BASE_URL}/api/issue-plan?session_id=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to generate issue plan (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<IssuePlanResponse>;
}

export async function reviewPullRequest(
  sessionId: string,
  payload: PRReviewRequest,
): Promise<PRReviewResponse> {
  const response = await apiFetch(
    `${API_BASE_URL}/api/pr-review?session_id=${encodeURIComponent(sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        `Failed to review PR (${response.status}).`,
      ),
    );
  }

  return response.json() as Promise<PRReviewResponse>;
}
