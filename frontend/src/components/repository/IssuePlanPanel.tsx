import { useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { AlertCircle, Check, Copy, Loader2, Sparkles } from "lucide-react";
import { planIssue } from "../../services/api";
import type { IssuePlanResponse, SourceReference } from "../../types";
import "./IssuePlanPanel.css";

interface IssuePlanPanelProps {
  sessionId: string;
  onOpenSource: (ref: SourceReference) => void;
}

function IssuePlanPanel({ sessionId, onOpenSource }: IssuePlanPanelProps) {
  const [issueUrl, setIssueUrl] = useState("");
  const [issueText, setIssueText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IssuePlanResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!sessionId || loading) return;
    if (!issueUrl.trim() && !issueText.trim()) {
      setError("Paste a public GitHub issue URL or describe the issue below.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await planIssue(sessionId, {
        issue_url: issueUrl.trim() || undefined,
        issue_text: issueText.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate fix plan.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPlan = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.plan_markdown);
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
          GITHUB ISSUE URL (OPTIONAL)
          <input
            type="url"
            className="ip-input"
            placeholder="https://github.com/owner/repo/issues/123"
            value={issueUrl}
            onChange={(e) => setIssueUrl(e.target.value)}
            disabled={loading}
          />
        </label>

        <label className="ip-label">
          ISSUE DESCRIPTION / NOTES
          <textarea
            className="ip-textarea"
            placeholder="Paste an issue description, bug report, or extra context..."
            value={issueText}
            onChange={(e) => setIssueText(e.target.value)}
            disabled={loading}
          />
        </label>

        <div className="ip-actions">
          <span className="ip-hint">
            Uses your indexed repo + detected tests to draft a grounded PR plan.
          </span>
          <button
            type="submit"
            className="ip-submit"
            disabled={loading || (!issueUrl.trim() && !issueText.trim())}
          >
            {loading ? (
              <Loader2 size={13} className="loading-icon" aria-hidden="true" />
            ) : (
              <Sparkles size={13} aria-hidden="true" />
            )}
            {loading ? "PLANNING FIX..." : "GENERATE FIX PLAN"}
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
              &gt; {result.title} ({result.issue_source})
            </span>
            <button
              type="button"
              className="ob-copy-btn"
              onClick={() => void handleCopyPlan()}
            >
              {copied ? <Check size={10} aria-hidden="true" /> : <Copy size={10} aria-hidden="true" />}
              {copied ? "COPIED" : "COPY PLAN"}
            </button>
          </div>

          {(result.candidate_files.length > 0 || result.related_tests.length > 0) && (
            <div className="ip-chips-row">
              {result.candidate_files.length > 0 && (
                <div className="ip-chips-group">
                  <span className="ip-chips-label">FILES:</span>
                  {result.candidate_files.map((ref) => (
                    <button
                      key={`${ref.source}-${ref.start_line ?? "na"}`}
                      type="button"
                      className="ip-chip"
                      onClick={() => onOpenSource(ref)}
                      title="Open file in source preview"
                    >
                      {ref.source}
                      {ref.start_line != null && ref.end_line != null
                        ? `:${ref.start_line}-${ref.end_line}`
                        : ""}
                    </button>
                  ))}
                </div>
              )}

              {result.related_tests.length > 0 && (
                <div className="ip-chips-group">
                  <span className="ip-chips-label">RELATED TESTS:</span>
                  {result.related_tests.map((testPath) => (
                    <button
                      key={testPath}
                      type="button"
                      className="ip-chip is-test"
                      onClick={() => onOpenSource({ source: testPath })}
                      title="Open test file in source preview"
                    >
                      {testPath}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="ip-markdown">
            <ReactMarkdown>{result.plan_markdown}</ReactMarkdown>
          </div>
        </article>
      )}
    </div>
  );
}

export default IssuePlanPanel;
