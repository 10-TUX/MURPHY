import { useRef, useState } from "react";
import { Upload, FileArchive, Loader2 } from "lucide-react";
import { uploadRepository } from "../../services/api";

function RepositoryUpload() {
  const inputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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

      console.log("Repository upload response:", result);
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

  return (
    <section style={{ width: "100%", maxWidth: "600px" }}>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFileChange(event.dataTransfer.files[0]);
        }}
        role="button"
        tabIndex={0}
        style={{
          border: "2px dashed #888",
          borderRadius: "16px",
          padding: "50px 30px",
          textAlign: "center",
          cursor: "pointer",
          background: "#fafafa",
        }}
      >
        <Upload size={40} />

        <h2>Upload your repository</h2>

        <p>Drop a ZIP file here or click to browse</p>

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

      {selectedFile && (
        <div
          style={{
            marginTop: "16px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "16px",
            border: "1px solid #ddd",
            borderRadius: "12px",
          }}
        >
          <FileArchive size={22} />

          <span style={{ flex: 1 }}>
            {selectedFile.name}
          </span>

          <button
            onClick={handleUpload}
            disabled={isUploading}
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              border: "none",
              cursor: isUploading ? "not-allowed" : "pointer",
            }}
          >
            {isUploading ? (
              <>
                <Loader2
                  size={16}
                  style={{
                    verticalAlign: "middle",
                    marginRight: "6px",
                  }}
                />
                Uploading...
              </>
            ) : (
              "Analyze Repository"
            )}
          </button>
        </div>
      )}

      {error && (
        <p style={{ marginTop: "12px" }}>
          ❌ {error}
        </p>
      )}

      {success && (
        <p style={{ marginTop: "12px" }}>
          ✅ {success}
        </p>
      )}
    </section>
  );
}

export default RepositoryUpload;