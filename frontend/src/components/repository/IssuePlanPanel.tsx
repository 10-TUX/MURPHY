import { useCallback, useEffect, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { getGoodFirstIssues, planIssue } from "../../services/api";
import type {
  GoodFirstIssuesResponse,
  IssuePlanResponse,
  SourceReference,
} from "../../types";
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

  // Good First Issues discovery state
  const [repoLookupUrl, setRepoLookupUrl] = useState("");
  const [starterData, setStarterData] = useState<GoodFirstIssuesResponse | null>(null);
  const [starterLoading, setStarterLoading] = useState<boolean>(Boolean(sessionId));
  const [starterError, setStarterError] = useState<string | null>(null);

  const loadStarterIssues = useCallback(
    async (explicitRepoUrl?: string) => {
      if (!sessionId) return;
      setStarterLoading(true);
      setStarterError(null);
      try {
        const res = await getGoodFirstIssues(sessionId, explicitRepoUrl);
        setStarterData(res);
      } catch (err) {
        setStarterData(null);
        setStarterError(
          err instanceof Error
            ? err.message
            : "Could not load open GitHub issues.",
        );
      } finally {
        setStarterLoading(false);
      }
    },
    [sessionId],
  );

  // Auto-discover starter issues on mount for cloned/GitHub-linked sessions
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    getGoodFirstIssues(sessionId)
      .then((res) => {
        if (cancelled) return;
        setStarterData(res);
        setStarterError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setStarterData(null);
        setStarterError(
          err instanceof Error
            ? err.message
            : "Could not load open GitHub issues.",
        );
      })
      .finally(() => {
        if (!cancelled) setStarterLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const runPlan = async (targetUrl?: string, targetText?: string) => {
    if (!sessionId || loading) return;
    const cleanUrl = (targetUrl ?? issueUrl).trim();
    const cleanText = (targetText ?? issueText).trim();
    if (!cleanUrl && !cleanText) {
      setError("Paste a public GitHub issue URL or describe the issue below.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await planIssue(sessionId, {
        issue_url: cleanUrl || undefined,
        issue_text: cleanText || undefined,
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

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runPlan();
  };

  const handlePickStarterIssue = (url: string) => {
    setIssueUrl(url);
    void runPlan(url, "");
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
      {/* Good First Issues Finder */}
      <section className="ip-starter" aria-label="Good first issues">
        <div className="ip-starter-head">
          <div className="ip-starter-title-row">
            <span className="ip-starter-kicker">
              &gt; GOOD_FIRST_ISSUES
              {starterData ? ` // ${starterData.repository}` : ""}
            </span>
            {starterData?.used_fallback_labels && (
              <span className="ip-starter-badge">RECENT OPEN</span>
            )}
          </div>
          <div className="ip-starter-controls">
            <input
              type="url"
              className="ip-starter-input"
              placeholder="Optional: https://github.com/owner/repo"
              value={repoLookupUrl}
              onChange={(e) => setRepoLookupUrl(e.target.value)}
              disabled={starterLoading}
            />
            <button
              type="button"
              className="ob-copy-btn"
              onClick={() => void loadStarterIssues(repoLookupUrl || undefined)}
              disabled={starterLoading}
              title="Fetch open starter issues from GitHub"
            >
              {starterLoading ? (
                <Loader2 size={11} className="loading-icon" aria-hidden="true" />
              ) : (
                <RefreshCw size={11} aria-hidden="true" />
              )}
              {starterLoading ? "LOADING" : "FIND ISSUES"}
            </button>
          </div>
        </div>

        <div className="ip-starter-body">
          {starterLoading && !starterData && (
            <p className="ip-starter-empty">Checking GitHub for open starter issues...</p>
          )}

          {!starterLoading && starterError && (
            <p className="ip-starter-empty">{starterError}</p>
          )}

          {!starterLoading && starterData && starterData.issues.length === 0 && (
            <p className="ip-starter-empty">
              No open issues found for {starterData.repository}. Paste an issue description below to plan a fix.
            </p>
          )}

          {starterData && starterData.issues.length > 0 && (
            <div className="ip-starter-list">
              {starterData.issues.map((issue) => (
                <div key={issue.number} className="ip-issue-row">
                  <div className="ip-issue-meta">
                    <a
                      href={issue.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="ip-issue-title"
                    >
                      <span className="ip-issue-num">#{issue.number}</span>
                      <span>{issue.title}</span>
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                    <div className="ip-issue-sub">
                      <span>@{issue.author}</span>
                      <span className="ip-issue-comments">
                        <MessageSquare size={10} aria-hidden="true" />
                        {issue.comments}
                      </span>
                      {issue.labels.map((label) => {
                        const isStarter =
                          label.toLowerCase().includes("good first") ||
                          label.toLowerCase().includes("help wanted");
                        return (
                          <span
                            key={label}
                            className={`ip-issue-label${isStarter ? " is-starter" : ""}`}
                          >
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ip-plan-pick-btn"
                    onClick={() => handlePickStarterIssue(issue.url)}
                    disabled={loading}
                  >
                    PLAN FIX
                    <ArrowRight size={11} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <form className="ip-form" onSubmit={handleSubmit}>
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
