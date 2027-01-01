import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import ReactMarkdown from "react-markdown";
import Prism from "react-syntax-highlighter/dist/esm/prism";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FileCode2,
  FolderOpen,
  GitBranch,
  GitPullRequest,
  ListChecks,
  Loader2,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteSession,
  getFiles,
  getHistory,
  getStatus,
  streamQueryRepository,
} from "../services/api";
import MurphyWordmark from "../components/common/MurphyWordmark";
import FileTree from "../components/repository/FileTree";

const ArchitectureDiagram = lazy(
  () => import("../components/repository/ArchitectureDiagram"),
);
const FilePreviewDrawer = lazy(
  () => import("../components/repository/FilePreviewDrawer"),
);
const OnboardingPanel = lazy(
  () => import("../components/repository/OnboardingPanel"),
);
const IssuePlanPanel = lazy(
  () => import("../components/repository/IssuePlanPanel"),
);
const PRReviewPanel = lazy(
  () => import("../components/repository/PRReviewPanel"),
);

function PanelFallback({ label }: { label: string }) {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        padding: "24px",
        fontFamily: "var(--font-mono)",
        fontSize: "11px",
        letterSpacing: "0.08em",
        color: "var(--ink-muted)",
      }}
    >
      <Loader2 size={14} className="loading-icon" aria-hidden="true" />
      <span>LOADING {label}...</span>
    </div>
  );
}
import {
  buildFileTree,
  collectFolderPaths,
  getAncestorFolders,
  normalizeRepoPath,
} from "../components/repository/fileTreeUtils";
import type {
  FileMetadata,
  HistoryMessage,
  RepositoryUploadResponse,
  SourceReference,
} from "../types";
import "./RepositoryPage.css";

interface ChatEntry extends HistoryMessage {
  sources?: SourceReference[];
  attachedFiles?: string[];
}

interface LocationState {
  upload?: RepositoryUploadResponse;
}

const STARTER_PROMPTS = [
  "Give me an architectural overview of this repository.",
  "What are the main entry points and how do they connect?",
  "List the key modules and their responsibilities.",
  "Are there any potential bugs, missing validations, or improvements?",
];

function formatSource(ref: SourceReference): string {
  if (ref.start_line != null && ref.end_line != null) {
    return `${ref.source}:${ref.start_line}-${ref.end_line}`;
  }
  return ref.source;
}

function CopyButton({ text, label = "COPY" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked in restricted browser contexts.
    }
  };

  return (
    <button type="button" className="repo-copy-btn" onClick={() => void handleCopy()}>
      {copied ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
      {copied ? "COPIED" : label}
    </button>
  );
}

function RepositoryPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as LocationState | null) ?? null;

  const sessionId =
    searchParams.get("session") ?? state?.upload?.session_id ?? "";

  const [files, setFiles] = useState<FileMetadata[]>(
    state?.upload?.files ?? [],
  );
  const [fileQuery, setFileQuery] = useState("");
  const [activeExt, setActiveExt] = useState<string>("all");
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () => new Set(),
  );
  const [highlightedSource, setHighlightedSource] = useState<string | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [statusText, setStatusText] = useState<string>("CONNECTING");
  const [hasSessionError, setHasSessionError] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<string>("");
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [isDragOverChat, setIsDragOverChat] = useState<boolean>(false);
  const [isQuerying, setIsQuerying] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isExplorerOpen, setIsExplorerOpen] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<
    "chat" | "flow" | "onboarding" | "issue" | "pr"
  >(
    searchParams.get("view") === "flow"
      ? "flow"
      : searchParams.get("view") === "onboarding"
        ? "onboarding"
        : searchParams.get("view") === "issue"
          ? "issue"
          : searchParams.get("view") === "pr"
            ? "pr"
            : "chat",
  );
  const [previewTarget, setPreviewTarget] = useState<{
    path: string;
    startLine?: number | null;
    endLine?: number | null;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dragDepthRef = useRef<number>(0);

  const displayedStatus = sessionId ? statusText : "NO SESSION";
  const displayedHasError = sessionId ? hasSessionError : true;
  const displayedError = sessionId
    ? error
    : "No repository session selected. Upload a ZIP archive or load a local directory first.";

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isQuerying]);

  const topExtensions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const file of files) {
      const ext = file.extension || "other";
      counts.set(ext, (counts.get(ext) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [files]);

  const filteredFiles = useMemo(() => {
    const needle = fileQuery.trim().toLowerCase();
    return files.filter((file) => {
      const matchesExt = activeExt === "all" || file.extension === activeExt;
      const normalized = file.relative_path.replace(/\\/g, "/").toLowerCase();
      const matchesQuery = !needle || normalized.includes(needle);
      return matchesExt && matchesQuery;
    });
  }, [files, fileQuery, activeExt]);

  const allFolderPaths = useMemo(
    () => collectFolderPaths(buildFileTree(files)),
    [files],
  );

  const isFilteringFiles = Boolean(fileQuery.trim()) || activeExt !== "all";
  const areAllExpanded =
    allFolderPaths.length > 0 && expandedFolders.size >= allFolderPaths.length;

  const handleToggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const handleToggleAllFolders = () => {
    if (areAllExpanded) {
      setExpandedFolders(new Set());
    } else {
      setExpandedFolders(new Set(allFolderPaths));
    }
  };

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || !sessionId || isQuerying) return;

    const currentAttachments = [...attachedFiles];

    setError(null);
    setIsQuerying(true);
    setQuestion("");
    setAttachedFiles([]);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: trimmed, attachedFiles: currentAttachments },
      { role: "assistant", content: "", sources: [] },
    ]);

    try {
      await streamQueryRepository(
        sessionId,
        trimmed,
        {
          onSources(sources) {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              if (last && last.role === "assistant") {
                copy[copy.length - 1] = { ...last, sources };
              }
              return copy;
            });
          },
          onToken(text) {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              if (last && last.role === "assistant") {
                copy[copy.length - 1] = {
                  ...last,
                  content: last.content + text,
                };
              }
              return copy;
            });
          },
        },
        currentAttachments,
      );
    } catch (queryError) {
      // Drop optimistic user + assistant bubbles and restore question & attachments for retry.
      setMessages((prev) => prev.slice(0, -2));
      setQuestion(trimmed);
      setAttachedFiles(currentAttachments);
      setError(
        queryError instanceof Error
          ? queryError.message
          : "Failed to query repository.",
      );
    } finally {
      setIsQuerying(false);
    }
  };

  const handleAttachFile = (rawPath: string) => {
    const normalized = normalizeRepoPath(rawPath);
    if (!normalized) return;
    setActiveView("chat");
    setAttachedFiles((prev) => {
      if (prev.includes(normalized) || prev.length >= 6) return prev;
      return [...prev, normalized];
    });
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleRemoveAttachedFile = (pathToRemove: string) => {
    setAttachedFiles((prev) => prev.filter((item) => item !== pathToRemove));
  };

  const isMurphyFileDrag = (event: DragEvent<HTMLElement>) =>
    Array.from(event.dataTransfer.types).includes("application/x-murphy-file");

  const handleChatDragEnter = (event: DragEvent<HTMLElement>) => {
    if (!isMurphyFileDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOverChat(true);
  };

  const handleChatDragOver = (event: DragEvent<HTMLElement>) => {
    if (!isMurphyFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleChatDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!isMurphyFileDrag(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOverChat(false);
    }
  };

  const handleChatDrop = (event: DragEvent<HTMLElement>) => {
    const rawPath = event.dataTransfer.getData("application/x-murphy-file");
    dragDepthRef.current = 0;
    setIsDragOverChat(false);
    if (!rawPath) return;
    event.preventDefault();
    handleAttachFile(rawPath);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion(question);
    }
  };

  const handleFileShortcut = (relativePath: string) => {
    setActiveView("chat");
    setIsExplorerOpen(false);
    setPreviewTarget({ path: relativePath });
  };

  const handleAskAboutModule = (modulePath: string) => {
    setActiveView("chat");
    setPreviewTarget(null);
    handleAttachFile(modulePath);
    setQuestion(
      `Explain ${modulePath} and how it connects to the rest of the repository.`,
    );
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleCitationClick = (ref: SourceReference) => {
    setHighlightedSource(ref.source);
    setActiveExt("all");
    setFileQuery("");
    const ancestors = getAncestorFolders(ref.source);
    if (ancestors.length > 0) {
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        for (const folder of ancestors) next.add(folder);
        return next;
      });
    }
    setPreviewTarget({
      path: ref.source,
      startLine: ref.start_line,
      endLine: ref.end_line,
    });
    window.setTimeout(() => setHighlightedSource(null), 2200);
  };

  const handleEndSession = async () => {
    if (!sessionId || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteSession(sessionId);
      navigate("/");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Failed to end session.",
      );
      setIsDeleting(false);
    }
  };

  return (
    <main className="repo-shell">
      <div className="grain-layer" aria-hidden="true" />
      <header className="repo-header">
        <div className="repo-header-left">
          <Link to="/" className="repo-brand-link" aria-label="MURPHY Home">
            <MurphyWordmark className="repo-wordmark" compact />
          </Link>
          <span
            className={`repo-status-badge${displayedHasError ? " is-error" : ""}`}
          >
            <span className="repo-status-dot" aria-hidden="true" />
            {displayedStatus}
          </span>
          {sessionId && (
            <span className="repo-session-meta">
              SESSION {sessionId.slice(0, 8)} · {files.length} FILES
            </span>
          )}
        </div>

        <div className="repo-header-actions">
          <button
            type="button"
            className="repo-files-toggle"
            onClick={() => setIsExplorerOpen((prev) => !prev)}
            aria-expanded={isExplorerOpen}
            aria-label="Toggle file explorer"
          >
            <FolderOpen size={13} aria-hidden="true" />
            FILES
          </button>
          <div className="repo-view-tabs" role="tablist" aria-label="Workspace view">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "chat"}
              className={`repo-view-tab${activeView === "chat" ? " is-active" : ""}`}
              onClick={() => setActiveView("chat")}
            >
              <MessageSquare size={12} aria-hidden="true" />
              CHAT
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "flow"}
              className={`repo-view-tab${activeView === "flow" ? " is-active" : ""}`}
              onClick={() => setActiveView("flow")}
            >
              <GitBranch size={12} aria-hidden="true" />
              FLOW DIAGRAM
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "onboarding"}
              className={`repo-view-tab${activeView === "onboarding" ? " is-active" : ""}`}
              onClick={() => setActiveView("onboarding")}
            >
              <BookOpen size={12} aria-hidden="true" />
              ONBOARDING
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "issue"}
              className={`repo-view-tab${activeView === "issue" ? " is-active" : ""}`}
              onClick={() => setActiveView("issue")}
            >
              <ListChecks size={12} aria-hidden="true" />
              ISSUE PLAN
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === "pr"}
              className={`repo-view-tab${activeView === "pr" ? " is-active" : ""}`}
              onClick={() => setActiveView("pr")}
            >
              <GitPullRequest size={12} aria-hidden="true" />
              PR REVIEW
            </button>
          </div>
          <Link to="/" className="repo-back-link">
            <ArrowLeft size={13} aria-hidden="true" />
            NEW REPOSITORY
          </Link>
          {sessionId && (
            <button
              type="button"
              className="repo-end-button"
              onClick={() => void handleEndSession()}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <Loader2 size={13} className="loading-icon" aria-hidden="true" />
              ) : (
                <Trash2 size={13} aria-hidden="true" />
              )}
              END SESSION
            </button>
          )}
        </div>
      </header>

      <div className="repo-workspace">
        {isExplorerOpen && (
          <div
            className="repo-drawer-backdrop"
            onClick={() => setIsExplorerOpen(false)}
            aria-hidden="true"
          />
        )}
        <aside
          className={`repo-sidebar${isExplorerOpen ? " is-mobile-open" : ""}`}
          aria-label="Indexed files"
        >
          <div className="repo-panel-header">
            <span>&gt; EXPLORER</span>
            <div className="repo-panel-header-right">
              <span>
                {filteredFiles.length}/{files.length}
              </span>
              {allFolderPaths.length > 0 && !isFilteringFiles && (
                <button
                  type="button"
                  className="repo-tree-action"
                  onClick={handleToggleAllFolders}
                  title={areAllExpanded ? "Collapse all folders" : "Expand all folders"}
                  aria-label={areAllExpanded ? "Collapse all folders" : "Expand all folders"}
                >
                  {areAllExpanded ? (
                    <ChevronsDownUp size={13} aria-hidden="true" />
                  ) : (
                    <ChevronsUpDown size={13} aria-hidden="true" />
                  )}
                </button>
              )}
              <button
                type="button"
                className="repo-tree-action repo-sidebar-close"
                onClick={() => setIsExplorerOpen(false)}
                aria-label="Close file explorer"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="repo-file-tools">
            <div className="repo-file-search-wrap">
              <Search
                size={13}
                className="repo-file-search-icon"
                aria-hidden="true"
              />
              <input
                type="text"
                className="repo-file-search"
                placeholder="Filter files..."
                value={fileQuery}
                onChange={(event) => setFileQuery(event.target.value)}
                aria-label="Filter indexed files"
              />
            </div>

            {topExtensions.length > 0 && (
              <div className="repo-ext-filters">
                <button
                  type="button"
                  className={`repo-ext-chip${activeExt === "all" ? " is-active" : ""}`}
                  onClick={() => setActiveExt("all")}
                >
                  all
                </button>
                {topExtensions.map(([ext, count]) => (
                  <button
                    key={ext}
                    type="button"
                    className={`repo-ext-chip${activeExt === ext ? " is-active" : ""}`}
                    onClick={() =>
                      setActiveExt((prev) => (prev === ext ? "all" : ext))
                    }
                  >
                    {ext} ({count})
                  </button>
                ))}
              </div>
            )}
          </div>

          <FileTree
            files={filteredFiles}
            expandedPaths={expandedFolders}
            forceExpandAll={isFilteringFiles}
            activePath={previewTarget?.path ?? null}
            highlightedPath={highlightedSource}
            emptyMessage={
              files.length === 0 ? "No files loaded." : "No matching files."
            }
            onToggleFolder={handleToggleFolder}
            onSelectFile={handleFileShortcut}
          />
        </aside>

        <section className="repo-chat-panel" aria-label="Repository workspace">
          {activeView === "flow" ? (
            <>
              <div className="repo-panel-header">
                <span>&gt; ARCHITECTURE_FLOW_DIAGRAM</span>
                <span>STATIC DEPENDENCY &amp; LAYER MAP</span>
              </div>
              {sessionId ? (
                <Suspense fallback={<PanelFallback label="FLOW DIAGRAM" />}>
                  <ArchitectureDiagram
                    sessionId={sessionId}
                    onAskAboutModule={handleAskAboutModule}
                  />
                </Suspense>
              ) : (
                <div className="repo-error-banner" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}
            </>
          ) : activeView === "onboarding" ? (
            <>
              <div className="repo-panel-header">
                <span>&gt; CONTRIBUTOR_ONBOARDING_PACK</span>
                <span>SETUP · TESTS · CI · STARTER FILES</span>
              </div>
              {sessionId ? (
                <Suspense fallback={<PanelFallback label="ONBOARDING" />}>
                  <OnboardingPanel
                    sessionId={sessionId}
                    onOpenFile={(path) => handleFileShortcut(path)}
                  />
                </Suspense>
              ) : (
                <div className="repo-error-banner" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}
            </>
          ) : activeView === "issue" ? (
            <>
              <div className="repo-panel-header">
                <span>&gt; GITHUB_ISSUE_FIX_PLANNER</span>
                <span>ISSUE URL OR TEXT → GROUNDED PR PLAN</span>
              </div>
              {sessionId ? (
                <Suspense fallback={<PanelFallback label="ISSUE PLANNER" />}>
                  <IssuePlanPanel
                    sessionId={sessionId}
                    onOpenSource={(ref) => {
                      setActiveView("chat");
                      handleCitationClick(ref);
                    }}
                  />
                </Suspense>
              ) : (
                <div className="repo-error-banner" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}
            </>
          ) : activeView === "pr" ? (
            <>
              <div className="repo-panel-header">
                <span>&gt; PULL_REQUEST_DIFF_REVIEWER</span>
                <span>PR URL OR GIT DIFF → RISKS &amp; TEST CHECK</span>
              </div>
              {sessionId ? (
                <Suspense fallback={<PanelFallback label="PR REVIEWER" />}>
                  <PRReviewPanel
                    sessionId={sessionId}
                    onOpenFile={(path) => handleFileShortcut(path)}
                  />
                </Suspense>
              ) : (
                <div className="repo-error-banner" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}
            </>
          ) : (
            <>
          <div className="repo-panel-header">
            <span>&gt; RAG_QUERY_TERMINAL</span>
            <span>ENTER TO SEND · SHIFT+ENTER FOR NEWLINE</span>
          </div>

          <div className="repo-chat-split">
          <div
            className={`repo-chat-main${isDragOverChat ? " is-drag-over" : ""}`}
            onDragEnter={handleChatDragEnter}
            onDragOver={handleChatDragOver}
            onDragLeave={handleChatDragLeave}
            onDrop={handleChatDrop}
          >
          {isDragOverChat && (
            <div className="repo-drop-overlay" aria-hidden="true">
              <Paperclip size={22} />
              <span>DROP FILE TO ATTACH TO CHAT</span>
            </div>
          )}
          <div className="repo-messages">
            {messages.length === 0 ? (
              <div className="repo-empty-state">
                <h1 className="repo-empty-title">
                  &gt; READY FOR CODEBASE QUERIES
                </h1>
                <p className="repo-empty-text">
                  Ask anything about your indexed repository. Click any file on
                  the left to explain it, or start with a prompt below.
                </p>
                <div className="repo-starter-grid">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="repo-starter-card"
                      onClick={() => void submitQuestion(prompt)}
                      disabled={!sessionId || isQuerying}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => {
                const isUser = message.role === "user";
                return (
                  <article
                    key={`${message.role}-${index}`}
                    className={`repo-message repo-message-${isUser ? "user" : "assistant"}`}
                  >
                    <div className="repo-message-header">
                      <span className="repo-message-role">
                        {isUser ? "> USER" : "> MURPHY"}
                      </span>
                      {!isUser && <CopyButton text={message.content} />}
                    </div>

                    {isUser &&
                      message.attachedFiles &&
                      message.attachedFiles.length > 0 && (
                        <div className="repo-user-attachments">
                          {message.attachedFiles.map((filePath) => (
                            <span
                              key={filePath}
                              className="repo-attachment-chip is-static"
                              title={filePath}
                            >
                              <FileCode2 size={11} aria-hidden="true" />
                              {filePath.split("/").pop() ?? filePath}
                            </span>
                          ))}
                        </div>
                      )}

                    <div className="repo-message-body">
                      <ReactMarkdown
                        components={{
                          code({ className, children }) {
                            const match = /language-(\w+)/.exec(
                              className ?? "",
                            );
                            const raw = String(children).replace(/\n$/, "");
                            if (!match) {
                              return <code>{children}</code>;
                            }
                            return (
                              <div className="repo-code-block">
                                <div className="repo-code-toolbar">
                                  <span>{match[1].toUpperCase()}</span>
                                  <CopyButton text={raw} label="COPY CODE" />
                                </div>
                                <Prism
                                  language={match[1]}
                                  style={vscDarkPlus}
                                  PreTag="div"
                                  customStyle={{
                                    margin: 0,
                                    background: "#161915",
                                    fontSize: "12px",
                                  }}
                                >
                                  {raw}
                                </Prism>
                              </div>
                            );
                          },
                        }}
                      >
                        {message.content}
                      </ReactMarkdown>
                    </div>

                    {message.sources && message.sources.length > 0 && (
                      <div className="repo-sources">
                        {message.sources.map((ref, refIndex) => (
                          <button
                            type="button"
                            className="repo-source-chip"
                            key={`${ref.source}-${ref.start_line ?? "na"}-${refIndex}`}
                            onClick={() => handleCitationClick(ref)}
                            title="Open source file and highlight cited lines"
                          >
                            {formatSource(ref)}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {isQuerying && (
              <div className="repo-thinking" role="status">
                <Loader2
                  size={14}
                  className="loading-icon"
                  aria-hidden="true"
                />
                <span>RETRIEVING CONTEXT &amp; SYNTHESIZING...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {displayedError && (
            <div className="repo-error-banner" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{displayedError}</span>
              {sessionId && (
                <button
                  type="button"
                  className="repo-error-dismiss"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <form className="repo-composer-wrap" onSubmit={handleSubmit}>
            {attachedFiles.length > 0 && (
              <div className="repo-attachments" aria-label="Attached files">
                {attachedFiles.map((filePath) => (
                  <span
                    key={filePath}
                    className="repo-attachment-chip"
                    title={filePath}
                  >
                    <FileCode2 size={11} aria-hidden="true" />
                    <span>{filePath.split("/").pop() ?? filePath}</span>
                    <button
                      type="button"
                      className="repo-attachment-remove"
                      onClick={() => handleRemoveAttachedFile(filePath)}
                      aria-label={`Remove ${filePath}`}
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="repo-composer">
              <textarea
                ref={inputRef}
                rows={2}
                className="repo-input"
                placeholder={
                  attachedFiles.length > 0
                    ? "Ask about attached file(s)..."
                    : "Ask about files, functions, architecture... (or drag a file here)"
                }
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!sessionId || isQuerying}
              />
              <button
                type="submit"
                className="repo-send-button"
                disabled={!sessionId || isQuerying || !question.trim()}
              >
                {isQuerying ? (
                  <Loader2
                    size={14}
                    className="loading-icon"
                    aria-hidden="true"
                  />
                ) : (
                  <Send size={14} aria-hidden="true" />
                )}
                SEND
              </button>
            </div>
          </form>
          </div>
          {previewTarget && sessionId && (
            <Suspense fallback={<PanelFallback label="SOURCE PREVIEW" />}>
              <FilePreviewDrawer
                key={`${previewTarget.path}-${previewTarget.startLine ?? "all"}`}
                sessionId={sessionId}
                filePath={previewTarget.path}
                highlightStart={previewTarget.startLine}
                highlightEnd={previewTarget.endLine}
                onClose={() => setPreviewTarget(null)}
                onAskAboutFile={handleAskAboutModule}
              />
            </Suspense>
          )}
          </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default RepositoryPage;
