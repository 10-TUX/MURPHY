import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  History,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  listSessions,
  uploadLocalRepository,
  uploadRepository,
} from "../../services/api";
import type { SessionSummary } from "../../types";

type UploadMode = "zip" | "local";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function RepositoryUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [mode, setMode] = useState<UploadMode>("zip");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPath, setLocalPath] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeSessions, setActiveSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    listSessions()
      .then((res) => {
        if (!cancelled) {
          setActiveSessions(res.sessions.filter((s) => s.ready));
        }
      })
      .catch(() => {
        // Backend may not be running yet; keep home screen clean.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFileChange = (file?: File) => {
    if (!file) return;

    setError(null);
    setSuccess(null);

    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSelectedFile(null);
      setError("Please select a ZIP repository.");
      return;
    }

    setSelectedFile(file);
  };

  const handleUploadZip = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await uploadRepository(selectedFile);
      setSuccess(result.message || "Repository uploaded successfully.");
      navigate(
        `/repository?session=${encodeURIComponent(result.session_id)}`,
        { state: { upload: result } },
      );
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Repository upload failed.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadLocal = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = localPath.trim();
    if (!trimmed) return;

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await uploadLocalRepository(trimmed);
      setSuccess(result.message || "Repository loaded successfully.");
      navigate(
        `/repository?session=${encodeURIComponent(result.session_id)}`,
        { state: { upload: result } },
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load local repository.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const dropzoneClasses = [
    "repository-dropzone",
    isDragging ? "is-dragging" : "",
    selectedFile ? "has-file" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="repository-terminal" aria-label="Repository uploader">
      <div className="terminal-heading">
        <span className="terminal-heading-label">
          &gt; REPOSITORY_INGEST.SH
        </span>
        <span className="terminal-heading-status">
          <span className="terminal-status-dot" aria-hidden="true" />
          {isUploading
            ? "INDEXING"
            : (mode === "zip" && selectedFile) ||
                (mode === "local" && localPath.trim())
              ? "READY"
              : "STANDBY"}
        </span>
      </div>

      <div className="terminal-mode-tabs" role="tablist" aria-label="Input mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "zip"}
          className={`terminal-mode-tab${mode === "zip" ? " is-active" : ""}`}
          onClick={() => {
            setMode("zip");
            setError(null);
          }}
        >
          <FileArchive size={13} aria-hidden="true" />
          .ZIP ARCHIVE
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "local"}
          className={`terminal-mode-tab${mode === "local" ? " is-active" : ""}`}
          onClick={() => {
            setMode("local");
            setError(null);
          }}
        >
          <FolderOpen size={13} aria-hidden="true" />
          LOCAL PATH
        </button>
      </div>

      {mode === "zip" ? (
        <>
          <div
            className={dropzoneClasses}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              handleFileChange(event.dataTransfer.files[0]);
            }}
            role="button"
            tabIndex={0}
          >
            <div className="upload-icon" aria-hidden="true">
              <Upload size={22} />
            </div>

            <h2 className="upload-title">
              {selectedFile ? "ARCHIVE LOADED" : "UPLOAD REPOSITORY"}
            </h2>

            <p className="upload-description">
              {selectedFile
                ? selectedFile.name
                : "Drop a ZIP archive here or click to browse your local machine."}
            </p>

            <span className="upload-browse">
              {selectedFile ? "REPLACE ARCHIVE" : "SELECT .ZIP FILE"}
            </span>

            <input
              ref={inputRef}
              type="file"
              accept=".zip"
              hidden
              onChange={(event) => handleFileChange(event.target.files?.[0])}
            />
          </div>

          {selectedFile && (
            <div className="repository-selected">
              <div className="selected-file-info">
                <FileArchive size={20} aria-hidden="true" />
                <div className="selected-file-text">
                  <span className="selected-file-name">
                    {selectedFile.name}
                  </span>
                  <span className="selected-file-size">
                    {formatFileSize(selectedFile.size)}
                  </span>
                </div>
                <button
                  type="button"
                  className="selected-clear-btn"
                  onClick={() => {
                    setSelectedFile(null);
                    setError(null);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  disabled={isUploading}
                  aria-label="Clear selected archive"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                className="analyze-button"
                onClick={handleUploadZip}
                disabled={isUploading}
              >
                {isUploading ? (
                  <>
                    <Loader2
                      size={15}
                      className="loading-icon"
                      aria-hidden="true"
                    />
                    INDEXING REPOSITORY...
                  </>
                ) : (
                  "ANALYZE REPOSITORY"
                )}
              </button>
            </div>
          )}
        </>
      ) : (
        <form className="local-path-panel" onSubmit={handleLoadLocal}>
          <label htmlFor="local-repo-path" className="local-path-label">
            DIRECTORY PATH ON SERVER
          </label>
          <input
            id="local-repo-path"
            type="text"
            className="local-path-input"
            placeholder="e.g. C:\Users\you\projects\my-app"
            value={localPath}
            onChange={(event) => setLocalPath(event.target.value)}
            disabled={isUploading}
            autoComplete="off"
          />
          <p className="local-path-hint">
            Indexes supported source files directly without uploading a ZIP.
          </p>
          <button
            type="submit"
            className="analyze-button"
            disabled={isUploading || !localPath.trim()}
          >
            {isUploading ? (
              <>
                <Loader2
                  size={15}
                  className="loading-icon"
                  aria-hidden="true"
                />
                INDEXING REPOSITORY...
              </>
            ) : (
              "LOAD & INDEX DIRECTORY"
            )}
          </button>
        </form>
      )}

      <div className="terminal-footer">
        <span>
          {mode === "zip" ? "FORMAT: .ZIP ARCHIVE" : "MODE: LOCAL DIRECTORY"}
        </span>
        <span>PIPELINE: PARSE → CHUNK → FAISS</span>
      </div>

      {error && (
        <p className="terminal-message error-message" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {success && (
        <p className="terminal-message success-message" role="status">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>{success}</span>
        </p>
      )}

      {activeSessions.length > 0 && (
        <div className="active-sessions" aria-label="Active sessions">
          <div className="active-sessions-heading">
            <History size={12} aria-hidden="true" />
            <span>RESUME ACTIVE SESSION</span>
          </div>
          <div className="active-sessions-list">
            {activeSessions.map((session) => (
              <button
                key={session.session_id}
                type="button"
                className="active-session-chip"
                onClick={() =>
                  navigate(
                    `/repository?session=${encodeURIComponent(session.session_id)}`,
                  )
                }
              >
                <span>{session.repository_name}</span>
                <span className="active-session-id">
                  {session.session_id.slice(0, 6)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default RepositoryUpload;
