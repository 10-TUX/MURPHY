import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  GitBranch,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  loadDemoRepository,
  uploadGithubRepository,
  uploadLocalRepository,
  uploadRepository,
} from "../../services/api";

export type UploadMode = "zip" | "local" | "github";

interface RepositoryUploadProps {
  onBusyChange?: (busy: boolean) => void;
  mode?: UploadMode;
  onModeChange?: (mode: UploadMode) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function RepositoryUpload({
  onBusyChange,
  mode: controlledMode,
  onModeChange,
}: RepositoryUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [internalMode, setInternalMode] = useState<UploadMode>("zip");
  const mode = controlledMode ?? internalMode;
  const setMode = (nextMode: UploadMode) => {
    setInternalMode(nextMode);
    onModeChange?.(nextMode);
  };
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPath, setLocalPath] = useState<string>("");
  const [githubUrl, setGithubUrl] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    onBusyChange?.(isUploading);
  }, [isUploading, onBusyChange]);

  const handleFileChange = (file?: File) => {
    if (!file) return;
    setError(null);
    setSuccess(null);

    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSelectedFile(null);
      setError("Select a .zip archive.");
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
      setSuccess(result.message || "Repository indexed.");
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
      setSuccess(result.message || "Repository indexed.");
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

  const handleLoadGithub = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = githubUrl.trim();
    if (!trimmed) return;

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await uploadGithubRepository(trimmed);
      setSuccess(result.message || "GitHub repository cloned.");
      navigate(
        `/repository?session=${encodeURIComponent(result.session_id)}`,
        { state: { upload: result } },
      );
    } catch (ghError) {
      setError(
        ghError instanceof Error
          ? ghError.message
          : "Failed to clone GitHub repository.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadDemo = async () => {
    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await loadDemoRepository();
      setSuccess(result.message || "Demo repository loaded.");
      navigate(
        `/repository?session=${encodeURIComponent(result.session_id)}`,
        { state: { upload: result } },
      );
    } catch (demoError) {
      setError(
        demoError instanceof Error
          ? demoError.message
          : "Failed to load demo repository.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const dropzoneClasses = [
    "crt-dropzone",
    isDragging ? "is-dragging" : "",
    selectedFile ? "has-file" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="crt-terminal" aria-label="Repository uploader">
      <div className="crt-terminal-bar">
        <span>&gt; MURPHY_OS / INGEST</span>
        <span className="crt-terminal-status">
          <span className="crt-terminal-dot" aria-hidden="true" />
          {isUploading ? "INDEXING" : "ONLINE"}
        </span>
      </div>

      <div className="crt-mode-tabs" role="tablist" aria-label="Input mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "zip"}
          className={`crt-mode-tab${mode === "zip" ? " is-active" : ""}`}
          onClick={() => {
            setMode("zip");
            setError(null);
          }}
        >
          <FileArchive size={12} aria-hidden="true" />
          .ZIP
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "local"}
          className={`crt-mode-tab${mode === "local" ? " is-active" : ""}`}
          onClick={() => {
            setMode("local");
            setError(null);
          }}
        >
          <FolderOpen size={12} aria-hidden="true" />
          PATH
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "github"}
          className={`crt-mode-tab${mode === "github" ? " is-active" : ""}`}
          onClick={() => {
            setMode("github");
            setError(null);
          }}
        >
          <GitBranch size={12} aria-hidden="true" />
          GITHUB
        </button>
      </div>

      {mode === "zip" ? (
        <div className="crt-mode-body">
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
            <Upload size={18} className="crt-upload-icon" aria-hidden="true" />
            <span className="crt-upload-title">
              {selectedFile ? "ARCHIVE LOADED" : "DROP .ZIP ARCHIVE"}
            </span>
            <span className="crt-upload-sub">
              {selectedFile
                ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                : "or click to browse local machine"}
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
            <div className="crt-action-row">
              <button
                type="button"
                className="crt-clear-btn"
                onClick={() => {
                  setSelectedFile(null);
                  setError(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                disabled={isUploading}
                aria-label="Clear selected archive"
              >
                <X size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="crt-analyze-btn"
                onClick={handleUploadZip}
                disabled={isUploading}
              >
                {isUploading ? (
                  <>
                    <Loader2 size={13} className="loading-icon" aria-hidden="true" />
                    INDEXING...
                  </>
                ) : (
                  "ANALYZE REPO"
                )}
              </button>
            </div>
          )}
        </div>
      ) : mode === "local" ? (
        <form className="crt-local-form" onSubmit={handleLoadLocal}>
          <label htmlFor="local-repo-path" className="crt-local-label">
            SERVER DIRECTORY PATH
          </label>
          <input
            id="local-repo-path"
            type="text"
            className="crt-local-input"
            placeholder="C:\path\to\repository"
            value={localPath}
            onChange={(event) => setLocalPath(event.target.value)}
            disabled={isUploading}
            autoComplete="off"
          />
          <button
            type="submit"
            className="crt-analyze-btn"
            disabled={isUploading || !localPath.trim()}
          >
            {isUploading ? (
              <>
                <Loader2 size={13} className="loading-icon" aria-hidden="true" />
                INDEXING...
              </>
            ) : (
              "LOAD & INDEX"
            )}
          </button>
        </form>
      ) : (
        <form className="crt-local-form" onSubmit={handleLoadGithub}>
          <label htmlFor="github-repo-url" className="crt-local-label">
            PUBLIC GITHUB REPOSITORY URL
          </label>
          <input
            id="github-repo-url"
            type="url"
            className="crt-local-input"
            placeholder="https://github.com/owner/repo"
            value={githubUrl}
            onChange={(event) => setGithubUrl(event.target.value)}
            disabled={isUploading}
            autoComplete="off"
          />
          <button
            type="submit"
            className="crt-analyze-btn"
            disabled={isUploading || !githubUrl.trim()}
          >
            {isUploading ? (
              <>
                <Loader2 size={13} className="loading-icon" aria-hidden="true" />
                CLONING...
              </>
            ) : (
              "CLONE & INDEX"
            )}
          </button>
        </form>
      )}

      {error && (
        <p className="crt-msg crt-msg-error" role="alert">
          <AlertCircle size={12} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {success && (
        <p className="crt-msg crt-msg-ok" role="status">
          <CheckCircle2 size={12} aria-hidden="true" />
          <span>{success}</span>
        </p>
      )}

      <div className="crt-demo-row">
        <button
          type="button"
          className="crt-demo-btn"
          onClick={() => void handleLoadDemo()}
          disabled={isUploading}
        >
          <Sparkles size={11} aria-hidden="true" />
          TRY SAMPLE (MURPHY)
        </button>
      </div>
    </section>
  );
}

export default RepositoryUpload;
