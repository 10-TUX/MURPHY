import { useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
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
      className="ob-copy-btn"
      onClick={() => void handleCopy()}
    >
      {copied ? <Check size={10} aria-hidden="true" /> : <Copy size={10} aria-hidden="true" />}
      {copied ? "COPIED" : "COPY"}
    </button>
  );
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
      <div className="ob-hero">
        <div className="ob-hero-top">
          <h2 className="ob-repo-name">{data.repository_name}</h2>
          <span className="ip-hint">
            {data.docs_found.length} DOC(S) · {data.ci_workflows.length} CI WORKFLOW(S)
          </span>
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
      </div>

      <div className="ob-grid">
        {/* Setup, run, test, lint commands */}
        <section className="ob-card">
          <div className="ob-card-head">
            <span>&gt; COMMANDS (SETUP / TEST / LINT)</span>
            <span>{data.commands.length}</span>
          </div>
          <div className="ob-card-body">
            {data.commands.length === 0 ? (
              <p className="ob-empty">No runnable commands detected automatically.</p>
            ) : (
              data.commands.map((cmd, idx) => (
                <div key={`${cmd.command}-${idx}`} className="ob-cmd-row">
                  <div className="ob-cmd-meta">
                    <span className="ob-cmd-cat">{cmd.category}</span>
                    <span>
                      {cmd.label} · {cmd.source}
                    </span>
                  </div>
                  <div className="ob-cmd-line">
                    <code>{cmd.command}</code>
                    <CommandCopyButton command={cmd.command} />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recommended starter files */}
        <section className="ob-card">
          <div className="ob-card-head">
            <span>&gt; READ THESE FILES FIRST</span>
            <span>{data.starter_files.length}</span>
          </div>
          <div className="ob-card-body">
            {data.starter_files.length === 0 ? (
              <p className="ob-empty">No standard entrypoints detected.</p>
            ) : (
              data.starter_files.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  className="ob-starter-btn"
                  onClick={() => onOpenFile(item.path)}
                >
                  <span className="ob-starter-path">{item.path}</span>
                  <span className="ob-starter-reason">{item.reason}</span>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="ob-grid">
        {data.contributing_notes.length > 0 && (
          <section className="ob-card">
            <div className="ob-card-head">
              <span>&gt; CONTRIBUTION GUIDELINES</span>
              <span>CONTRIBUTING</span>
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
              <span>&gt; DOCS &amp; CI WORKFLOWS</span>
              <span>{data.docs_found.length + data.ci_workflows.length}</span>
            </div>
            <div className="ob-card-body">
              {data.docs_found.map((doc) => (
                <button
                  key={doc}
                  type="button"
                  className="ob-starter-btn"
                  onClick={() => onOpenFile(doc)}
                >
                  <span className="ob-starter-path">{doc}</span>
                  <span className="ob-starter-reason">Repository documentation</span>
                </button>
              ))}
              {data.ci_workflows.length > 0 && (
                <div className="ob-stack">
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
  );
}

export default OnboardingPanel;
