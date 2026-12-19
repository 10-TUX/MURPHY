import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  Loader2,
  Upload,
} from "lucide-react";
import { uploadRepository } from "../../services/api";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function RepositoryUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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

  const handleUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await uploadRepository(selectedFile);

      setSuccess(
        result.message || "Repository uploaded successfully.",
      );
      navigate(
        `/repository?session=${encodeURIComponent(result.session_id)}`,
        { state: { upload: result } },
      );
    } catch (uploadError) {
      const message =
        uploadError instanceof Error
          ? uploadError.message
          : "Repository upload failed.";

      setError(message);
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
          {isUploading ? "INDEXING" : selectedFile ? "READY" : "STANDBY"}
        </span>
      </div>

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
          onChange={(event) =>
            handleFileChange(event.target.files?.[0])
          }
        />
      </div>

      <div className="terminal-footer">
        <span>FORMAT: .ZIP ARCHIVE</span>
        <span>PIPELINE: PARSE → CHUNK → FAISS</span>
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
          </div>

          <button
            type="button"
            className="analyze-button"
            onClick={handleUpload}
            disabled={isUploading}
          >
            {isUploading ? (
              <>
                <Loader2 size={15} className="loading-icon" aria-hidden="true" />
                INDEXING REPOSITORY...
              </>
            ) : (
              "ANALYZE REPOSITORY"
            )}
          </button>
        </div>
      )}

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
    </section>
  );
}

export default RepositoryUpload;
