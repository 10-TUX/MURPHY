const API_BASE_URL = "http://localhost:8000";

export interface UploadRepositoryResponse {
  status: string;
  source: string;
  repository_path: string;
  session_id: string;
  filename?: string;
  file_count?: number;
  files?: string[];
  message: string;
}

export async function uploadRepository(
  file: File,
): Promise<UploadRepositoryResponse> {
  const formData = new FormData();

  formData.append("file", file);

  const response = await fetch(
    `${API_BASE_URL}/api/repo/upload`,
    {
      method: "POST",
      body: formData,
    },
  );

  if (!response.ok) {
    let message = `Upload failed (${response.status}).`;

    try {
      const error = await response.json();
      message = error.detail ?? message;
    } catch {
      // Keep the default error message.
    }

    throw new Error(message);
  }

  return response.json();
}