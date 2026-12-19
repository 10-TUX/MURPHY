import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  AlertCircle,
  ArrowLeft,
  FileCode2,
  Loader2,
  Send,
} from "lucide-react";
import {
  getFiles,
  getHistory,
  getStatus,
  queryRepository,
} from "../services/api";
import type {
  FileMetadata,
  HistoryMessage,
  RepositoryUploadResponse,
  SourceReference,
} from "../types";
import "./RepositoryPage.css";

interface ChatEntry extends HistoryMessage {
  sources?: SourceReference[];
}

interface LocationState {
  upload?: RepositoryUploadResponse;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSource(ref: SourceReference): string {
  if (ref.start_line != null && ref.end_line != null) {
    return `${ref.source}:${ref.start_line}-${ref.end_line}`;
  }
  return ref.source;
}

function RepositoryPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  const sessionId =
    searchParams.get("session") ?? state?.upload?.session_id ?? "";

  const [files, setFiles] = useState<FileMetadata[]>(
    state?.upload?.files ?? [],
  );
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [statusText, setStatusText] = useState<string>("CONNECTING");
  const [hasSessionError, setHasSessionError] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<string>("");
  const [isQuerying, setIsQuerying] = useState<boolean>(false);

  const displayedStatus = sessionId ? statusText : "NO SESSION";
  const displayedHasError = sessionId ? hasSessionError : true;
  const displayedError = sessionId
    ? error
    : "No repository session selected. Upload a ZIP archive first.";

  useEffect(() => {
    if (!sessionId) {
      return;
    }

    let cancelled = false;

    async function hydrateSession() {
      try {
        const [statusRes, filesRes, historyRes] = await Promise.all([
          getStatus(sessionId),
          getFiles(sessionId),
          getHistory(sessionId),
        ]);

        if (cancelled) return;
        setStatusText(statusRes.status.toUpperCase());
        setHasSessionError(statusRes.status !== "ready");
        setFiles(filesRes.files);
        setMessages(historyRes.messages);
        setError(null);
      } catch (loadError) {
        if (cancelled) return;
        setStatusText("OFFLINE");
        setHasSessionError(true);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Failed to load repository session.",
        );
      }
    }

    void hydrateSession();

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !sessionId || isQuerying) return;

    setError(null);
    setIsQuerying(true);
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);

    try {
      const response = await queryRepository(sessionId, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: response.answer,
          sources: response.sources,
        },
      ]);
    } catch (queryError) {
      setError(
        queryError instanceof Error
          ? queryError.message
          : "Failed to query repository.",
      );
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <main className="repo-shell">
      <header className="repo-header">
        <div className="repo-header-left">
          <Link to="/" className="repo-brand">
            M U R P H Y
          </Link>
          <span
            className={`repo-status-badge${displayedHasError ? " is-error" : ""}`}
          >
            {displayedStatus}
          </span>
        </div>

        <Link to="/" className="repo-back-link">
          <ArrowLeft size={14} aria-hidden="true" />
          NEW REPOSITORY
        </Link>
      </header>

      <div className="repo-workspace">
        <aside className="repo-sidebar" aria-label="Indexed files">
          <div className="repo-panel-header">
            <span>&gt; INDEXED_FILES</span>
            <span>{files.length}</span>
          </div>
          <ul className="repo-file-list">
            {files.length === 0 ? (
              <li className="repo-file-item">No files loaded.</li>
            ) : (
              files.map((file) => (
                <li className="repo-file-item" key={file.relative_path}>
                  <FileCode2 size={14} aria-hidden="true" />
                  <span>{file.relative_path}</span>
                  <span className="repo-file-size">
                    {formatSize(file.size_bytes)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </aside>

        <section className="repo-chat-panel" aria-label="Repository chat">
          <div className="repo-panel-header">
            <span>&gt; RAG_QUERY_TERMINAL</span>
            <span>{sessionId ? sessionId.slice(0, 8) : "NONE"}</span>
          </div>

          <div className="repo-messages">
            {messages.length === 0 ? (
              <p className="repo-empty-state">
                Ask anything about your indexed codebase. MURPHY answers using
                retrieved chunks and cites source line ranges.
              </p>
            ) : (
              messages.map((message, index) => (
                <article
                  key={`${message.role}-${index}`}
                  className={`repo-message repo-message-${message.role === "user" ? "user" : "assistant"}`}
                >
                  <div className="repo-message-role">
                    {message.role === "user" ? "> USER" : "> MURPHY"}
                  </div>
                  <div className="repo-message-body">
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                  {message.sources && message.sources.length > 0 && (
                    <div className="repo-sources">
                      {message.sources.map((ref, refIndex) => (
                        <span
                          className="repo-source-chip"
                          key={`${ref.source}-${ref.start_line ?? "na"}-${refIndex}`}
                        >
                          {formatSource(ref)}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          {displayedError && (
            <div className="repo-error-banner" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{displayedError}</span>
            </div>
          )}

          <form className="repo-composer" onSubmit={handleSubmit}>
            <input
              type="text"
              className="repo-input"
              placeholder="Ask about files, functions, architecture..."
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={!sessionId || isQuerying}
            />
            <button
              type="submit"
              className="repo-send-button"
              disabled={!sessionId || isQuerying || !question.trim()}
            >
              {isQuerying ? (
                <Loader2 size={14} className="loading-icon" aria-hidden="true" />
              ) : (
                <Send size={14} aria-hidden="true" />
              )}
              SEND
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

export default RepositoryPage;
