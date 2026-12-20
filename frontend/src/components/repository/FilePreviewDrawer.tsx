import { useEffect, useRef, useState } from "react";
import Prism from "react-syntax-highlighter/dist/esm/prism";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus";
import { Check, Copy, Loader2, MessageSquare, X } from "lucide-react";
import { getFileContent } from "../../services/api";
import type { FileContentResponse } from "../../types";
import "./FilePreviewDrawer.css";

interface FilePreviewDrawerProps {
  sessionId: string;
  filePath: string;
  highlightStart?: number | null;
  highlightEnd?: number | null;
  onClose: () => void;
  onAskAboutFile: (filePath: string) => void;
}

function FilePreviewDrawer({
  sessionId,
  filePath,
  highlightStart,
  highlightEnd,
  onClose,
  onAskAboutFile,
}: FilePreviewDrawerProps) {
  const [data, setData] = useState<FileContentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    getFileContent(sessionId, filePath)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load file.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId, filePath]);

  useEffect(() => {
    if (!data || !highlightStart || !bodyRef.current) return;
    const target = bodyRef.current.querySelector<HTMLElement>(
      `[data-line="${highlightStart}"]`,
    );
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [data, highlightStart]);

  const handleCopy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be restricted.
    }
  };

  const rangeStart = highlightStart ?? null;
  const rangeEnd = highlightEnd ?? highlightStart ?? null;

  return (
    <aside className="fp-drawer" aria-label={`Source preview for ${filePath}`}>
      <div className="fp-head">
        <div className="fp-head-info">
          <span className="fp-title">&gt; {filePath}</span>
          {data && (
            <span className="fp-meta">
              {data.language.toUpperCase()} · {data.line_count} LOC
              {rangeStart != null && rangeEnd != null
                ? ` · L${rangeStart}-${rangeEnd}`
                : ""}
            </span>
          )}
        </div>
        <div className="fp-head-actions">
          <button
            type="button"
            className="fp-action-btn"
            onClick={() => void handleCopy()}
            disabled={!data}
          >
            {copied ? (
              <Check size={12} aria-hidden="true" />
            ) : (
              <Copy size={12} aria-hidden="true" />
            )}
            {copied ? "COPIED" : "COPY"}
          </button>
          <button
            type="button"
            className="fp-action-btn is-accent"
            onClick={() => onAskAboutFile(filePath)}
          >
            <MessageSquare size={12} aria-hidden="true" />
            EXPLAIN
          </button>
          <button
            type="button"
            className="fp-close-btn"
            onClick={onClose}
            aria-label="Close source preview"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fp-body" ref={bodyRef}>
        {loading ? (
          <div className="fp-state">
            <Loader2 size={15} className="loading-icon" aria-hidden="true" />
            <span>LOADING SOURCE...</span>
          </div>
        ) : error || !data ? (
          <div className="fp-state is-error">{error ?? "File unavailable."}</div>
        ) : (
          <Prism
            language={data.language === "text" ? "plaintext" : data.language}
            style={vscDarkPlus}
            PreTag="div"
            showLineNumbers
            wrapLines
            lineProps={(lineNumber) => {
              const isHighlighted =
                rangeStart != null &&
                rangeEnd != null &&
                lineNumber >= rangeStart &&
                lineNumber <= rangeEnd;
              return {
                "data-line": lineNumber,
                style: isHighlighted
                  ? {
                      display: "block",
                      background: "rgba(166, 214, 42, 0.2)",
                      borderLeft: "3px solid #a6d62a",
                      paddingLeft: "6px",
                      marginLeft: "-9px",
                    }
                  : { display: "block" },
              };
            }}
            customStyle={{
              margin: 0,
              minHeight: "100%",
              padding: "12px 10px",
              background: "#161915",
              fontSize: "11.5px",
              lineHeight: 1.55,
            }}
          >
            {data.content}
          </Prism>
        )}
      </div>
    </aside>
  );
}

export default FilePreviewDrawer;
