import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, FileCode2, Loader2 } from "lucide-react";
import { getOnboardingPack } from "../../services/api";
import type { OnboardingPackResponse } from "../../types";
import "./OnboardingPanel.css";

interface OnboardingPanelProps {
  sessionId: string;
  onOpenFile: (path: string) => void;
}

function CommandCopyButton({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard may be blocked in restricted contexts.
    }
  };

  return (
    <button
      type="button"
      className={`ob-copy-btn${copied ? " is-copied" : ""}`}
      onClick={() => void handleCopy()}
      title="Copy command"
    >
      {copied ? (
        <Check size={12} aria-hidden="true" />
      ) : (
        <Copy size={12} aria-hidden="true" />
      )}
      <span>{copied ? "COPIED" : "COPY"}</span>
    </button>
  );
}

function shortSource(source: string): string {
  const normalized = source.replace(/\\/g, "/");
  const parts = normalized.split("/");
  if (parts.length <= 2) return normalized;
  return `…/${parts.slice(-2).join("/")}`;
}

function OnboardingPanel({ sessionId, onOpenFile }: OnboardingPanelProps) {
  const [data, setData] = useState<OnboardingPackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;

    getOnboardingPack(sessionId)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to build onboarding pack.",
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (loading) {
    return (
      <div className="ob-state">
        <Loader2 size={16} className="loading-icon" aria-hidden="true" />
        <span>SCANNING DOCS, SCRIPTS &amp; CI WORKFLOWS...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ob-state ob-state-error">
        <span>{error ?? "Could not generate onboarding pack."}</span>
      </div>
    );
  }

  return (
    <div className="ob-root">
      <div className="ob-inner">
        {/* Clean editorial hero header */}
        <header className="ob-hero">
          <div className="ob-hero-top">
            <div>
              <span className="ob-eyebrow">&gt; REPOSITORY OVERVIEW</span>
              <h2 className="ob-repo-name">{data.repository_name}</h2>
            </div>
            <div className="ob-hero-stats">
              <span>{data.docs_found.length} DOCS</span>
              <span>·</span>
              <span>{data.commands.length} COMMANDS</span>
              <span>·</span>
              <span>{data.ci_workflows.length} CI</span>
            </div>
          </div>
          <p className="ob-summary">{data.summary}</p>
          {data.tech_stack.length > 0 && (
            <div className="ob-stack">
              {data.tech_stack.map((item) => (
                <span key={item} className="ob-badge">
                  {item}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Balanced 2-column layout with generous breathing room */}
        <div className="ob-layout">
          {/* Primary column: clean grouped command list */}
          <section className="ob-card">
            <div className="ob-card-head">
              <span>&gt; QUICKSTART COMMANDS</span>
              <span className="ob-card-count">{data.commands.length}</span>
            </div>

            {data.commands.length === 0 ? (
              <div className="ob-card-body">
                <p className="ob-empty">
                  No runnable commands detected automatically.
                </p>
              </div>
            ) : (
              <div className="ob-cmd-list">
                {data.commands.map((cmd, idx) => (
                  <div key={`${cmd.command}-${idx}`} className="ob-cmd-item">
                    <div className="ob-cmd-top">
                      <div className="ob-cmd-title-row">
                        <span
                          className={`ob-cmd-cat is-${cmd.category.toLowerCase()}`}
                        >
                          {cmd.category}
                        </span>
                        <span className="ob-cmd-label">{cmd.label}</span>
                      </div>
                      <span className="ob-cmd-source" title={cmd.source}>
                        {shortSource(cmd.source)}
                      </span>
                    </div>

                    <div className="ob-cmd-bar">
                      <code>{cmd.command}</code>
                      <CommandCopyButton command={cmd.command} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Secondary column: starter files, contributing notes & docs */}
          <div className="ob-side-stack">
            <section className="ob-card">
              <div className="ob-card-head">
                <span>&gt; READ FIRST</span>
                <span className="ob-card-count">{data.starter_files.length}</span>
              </div>
              <div className="ob-list">
                {data.starter_files.length === 0 ? (
                  <p className="ob-empty ob-pad">
                    No standard entrypoints detected.
                  </p>
                ) : (
                  data.starter_files.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      className="ob-starter-row"
                      onClick={() => onOpenFile(item.path)}
                    >
                      <FileCode2
                        size={14}
                        className="ob-row-icon"
                        aria-hidden="true"
                      />
                      <div className="ob-starter-copy">
                        <span className="ob-starter-path">{item.path}</span>
                        <span className="ob-starter-reason">{item.reason}</span>
                      </div>
                      <ArrowUpRight
                        size={13}
                        className="ob-row-arrow"
                        aria-hidden="true"
                      />
                    </button>
                  ))
                )}
              </div>
            </section>

            {data.contributing_notes.length > 0 && (
              <section className="ob-card">
                <div className="ob-card-head">
                  <span>&gt; CONTRIBUTION NOTES</span>
                  <span className="ob-card-count">
                    {data.contributing_notes.length}
                  </span>
                </div>
                <div className="ob-card-body">
                  <ul className="ob-notes">
                    {data.contributing_notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {(data.ci_workflows.length > 0 || data.docs_found.length > 0) && (
              <section className="ob-card">
                <div className="ob-card-head">
                  <span>&gt; DOCS &amp; CI</span>
                  <span className="ob-card-count">
                    {data.docs_found.length + data.ci_workflows.length}
                  </span>
                </div>
                <div className="ob-list">
                  {data.docs_found.map((doc) => (
                    <button
                      key={doc}
                      type="button"
                      className="ob-starter-row"
                      onClick={() => onOpenFile(doc)}
                    >
                      <FileCode2
                        size={14}
                        className="ob-row-icon"
                        aria-hidden="true"
                      />
                      <div className="ob-starter-copy">
                        <span className="ob-starter-path">{doc}</span>
                        <span className="ob-starter-reason">Documentation</span>
                      </div>
                      <ArrowUpRight
                        size={13}
                        className="ob-row-arrow"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                  {data.ci_workflows.length > 0 && (
                    <div className="ob-ci-strip">
                      {data.ci_workflows.map((wf) => (
                        <span key={wf} className="ob-badge">
                          CI: {wf}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default OnboardingPanel;
