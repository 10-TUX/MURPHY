import { useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { AlertCircle, Check, Copy, GitPullRequest, Loader2 } from "lucide-react";
import { reviewPullRequest } from "../../services/api";
import type { PRReviewResponse } from "../../types";
import "./IssuePlanPanel.css";

interface PRReviewPanelProps {
  sessionId: string;
  onOpenFile: (path: string) => void;
}

function PRReviewPanel({ sessionId, onOpenFile }: PRReviewPanelProps) {
  const [prUrl, setPrUrl] = useState("");
  const [diffText, setDiffText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PRReviewResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!sessionId || loading) return;
    if (!prUrl.trim() && !diffText.trim()) {
      setError("Paste a public GitHub PR URL or a git diff below.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await reviewPullRequest(sessionId, {
        pr_url: prUrl.trim() || undefined,
        diff_text: diffText.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to review pull request.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.review_markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  return (
    <div className="ip-root">
      <form className="ip-form" onSubmit={(e) => void handleSubmit(e)}>
        <label className="ip-label">
          GITHUB PULL REQUEST URL (OPTIONAL)
          <input
            type="url"
            className="ip-input"
            placeholder="https://github.com/owner/repo/pull/42"
            value={prUrl}
            onChange={(e) => setPrUrl(e.target.value)}
            disabled={loading}
          />
        </label>

        <label className="ip-label">
          OR PASTE GIT DIFF
          <textarea
            className="ip-textarea"
            rows={5}
            placeholder="diff --git a/app/main.py b/app/main.py..."
            value={diffText}
            onChange={(e) => setDiffText(e.target.value)}
            disabled={loading}
          />
        </label>

        <div className="ip-actions">
          <span className="ip-hint">
            Summarizes changes, flags risks, and checks for missing tests.
          </span>
          <button
            type="submit"
            className="ip-submit"
            disabled={loading || (!prUrl.trim() && !diffText.trim())}
          >
            {loading ? (
              <Loader2 size={13} className="loading-icon" aria-hidden="true" />
            ) : (
              <GitPullRequest size={13} aria-hidden="true" />
            )}
            {loading ? "REVIEWING DIFF..." : "REVIEW PR / DIFF"}
          </button>
        </div>
      </form>

      {error && (
        <div className="repo-error-banner" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <article className="ip-result">
          <div className="ip-result-head">
            <span>
              &gt; {result.title} ({result.source})
            </span>
            <button
              type="button"
              className="ob-copy-btn"
              onClick={() => void handleCopy()}
            >
              {copied ? <Check size={10} aria-hidden="true" /> : <Copy size={10} aria-hidden="true" />}
              {copied ? "COPIED" : "COPY REVIEW"}
            </button>
          </div>

          {(result.changed_files.length > 0 || result.missing_tests.length > 0) && (
            <div className="ip-chips-row">
              {result.changed_files.length > 0 && (
                <div className="ip-chips-group">
                  <span className="ip-chips-label">CHANGED:</span>
                  {result.changed_files.map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      className="ip-chip"
                      onClick={() => onOpenFile(filePath)}
                      title="Open file in source preview"
                    >
                      {filePath}
                    </button>
                  ))}
                </div>
              )}

              {result.missing_tests.length > 0 && (
                <div className="ip-chips-group">
                  <span className="ip-chips-label">TEST CHECK:</span>
                  {result.missing_tests.map((note) => (
                    <span key={note} className="ip-chip is-test">
                      {note}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="ip-markdown">
            <ReactMarkdown>{result.review_markdown}</ReactMarkdown>
          </div>
        </article>
      )}
    </div>
  );
}

export default PRReviewPanel;
