import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Cpu, History, Monitor } from "lucide-react";
import MurphyWordmark from "../common/MurphyWordmark";
import RepositoryUpload from "../repository/RepositoryUpload";
import Computer3D from "./Computer3D";
import { getStatus, listSessions } from "../../services/api";
import type { SessionSummary } from "../../types";
import "./VintageComputer.css";

interface VintageComputerProps {
  onReplayIntro?: () => void;
}

const PIPELINE_STEPS = [
  { id: "01", name: "DISCOVER", note: "Filter ignored dirs & binaries" },
  { id: "02", name: "PARSE", note: "Python AST + generic fallback" },
  { id: "03", name: "CHUNK", note: "Language-aware line spans" },
  { id: "04", name: "EMBED", note: "Gemini / SentenceTransformers" },
  { id: "05", name: "RETRIEVE", note: "FAISS vector similarity + LLM" },
];

const SUPPORTED_EXTS = [
  { ext: ".py", hot: true },
  { ext: ".ts", hot: true },
  { ext: ".tsx", hot: true },
  { ext: ".js", hot: true },
  { ext: ".jsx", hot: false },
  { ext: ".java", hot: false },
  { ext: ".cpp", hot: false },
  { ext: ".c", hot: false },
  { ext: ".h", hot: false },
  { ext: ".go", hot: true },
  { ext: ".rs", hot: true },
  { ext: ".rb", hot: false },
  { ext: ".php", hot: false },
  { ext: ".cs", hot: false },
  { ext: ".swift", hot: false },
  { ext: ".kt", hot: false },
  { ext: ".sql", hot: false },
  { ext: ".v", hot: false },
  { ext: ".sv", hot: false },
  { ext: ".html", hot: false },
  { ext: ".css", hot: false },
  { ext: ".json", hot: false },
  { ext: ".yaml", hot: false },
  { ext: ".md", hot: false },
];

function RetroArrow({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 64 20"
      className="hw-retro-arrow"
      style={direction === "left" ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden="true"
    >
      <path
        d="M2 10 C18 9, 32 5, 58 2 C46 7, 46 13, 58 18 C32 15, 18 11, 2 10 Z"
        fill="#171a16"
      />
    </svg>
  );
}

function FlaredFlourish({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 110 42"
      className="hw-flourish"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden="true"
    >
      <path
        d="M2 2 C14 14, 34 20, 62 21 C34 22, 14 28, 2 40 Z"
        fill="#171a16"
      />
      <path
        d="M52 10 C60 17, 72 20, 88 21 C72 22, 60 25, 52 32 Z"
        fill="#171a16"
      />
      <path
        d="M84 15 C90 19, 98 20.5, 108 21 C98 21.5, 90 23, 84 27 Z"
        fill="#171a16"
      />
    </svg>
  );
}

function VintageComputer({ onReplayIntro }: VintageComputerProps) {
  const navigate = useNavigate();
  const [inspectMode, setInspectMode] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">(
    "checking",
  );
  const [activeSessions, setActiveSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([getStatus(), listSessions()])
      .then(([, sessionsRes]) => {
        if (cancelled) return;
        setApiState("online");
        setActiveSessions(sessionsRes.sessions.filter((s) => s.ready));
      })
      .catch(() => {
        if (cancelled) return;
        setApiState("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="hw-page">
      <div className="grain-layer" aria-hidden="true" />

      {/* Top technical header bar */}
      <header className="hw-topbar">
        <div className="hw-topbar-group">
          <div className="hw-meta-block">
            <span>CODE ASSISTANT</span>
            <span>MF-R 800</span>
          </div>
          <div className="hw-dot-matrix" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className="hw-status-pill">
            <span
              className={`hw-live-dot${apiState === "online" ? " is-live" : apiState === "offline" ? " is-off" : ""}`}
              aria-hidden="true"
            />
            <span>
              {apiState === "online"
                ? "API ONLINE"
                : apiState === "offline"
                  ? "API OFFLINE"
                  : "CHECKING"}
            </span>
          </div>
        </div>

        <div className="hw-topbar-center">
          <RetroArrow direction="right" />
          <button
            type="button"
            className="hw-wordmark-btn"
            onClick={onReplayIntro}
            title="Replay MURPHY intro"
          >
            <MurphyWordmark className="hw-wordmark" compact />
          </button>
          <RetroArrow direction="left" />
        </div>

        <div className="hw-topbar-group hw-topbar-right">
          <button
            type="button"
            className={`hw-inspect-toggle${inspectMode ? " is-active" : ""}`}
            onClick={() => setInspectMode((prev) => !prev)}
          >
            {inspectMode ? (
              <>
                <Monitor size={13} aria-hidden="true" />
                BACK TO SCREEN
              </>
            ) : (
              <>
                <Box size={13} aria-hidden="true" />
                3D INSPECT
              </>
            )}
          </button>
        </div>
      </header>

      {/* Hairline technical rule with flared flourishes */}
      <div className="hw-subrule" aria-hidden="true">
        <FlaredFlourish />
        <div className="hw-rule-line">
          <span className="hw-bar-solid" />
          <span className="hw-bar-pill" />
        </div>
        <span className="hw-subrule-label">FAST, GROUNDED, CODE-AWARE</span>
        <div className="hw-rule-line">
          <span className="hw-bar-pill" />
          <span className="hw-bar-solid" />
        </div>
        <FlaredFlourish flip />
      </div>

      {/* Main 3-column balanced hero stage */}
      <section className="hw-stage">
        <div className="hw-marquee" aria-hidden="true">
          <div className="hw-marquee-track">
            <span>INDEX THE CODEBASE · ASK ANYTHING · TRACE EVERY LINE · </span>
            <span>INDEX THE CODEBASE · ASK ANYTHING · TRACE EVERY LINE · </span>
          </div>
        </div>

        <div className="hw-studio-grid">
          {/* LEFT RAIL: Pipeline + Engine Specs */}
          <aside className="hw-side-rail" aria-label="RAG pipeline overview">
            <div className="hw-card">
              <div className="hw-card-head">
                <span>&gt; RAG_PIPELINE</span>
                <span>05 STAGES</span>
              </div>
              <ol className="hw-pipeline-list">
                {PIPELINE_STEPS.map((step) => (
                  <li key={step.id} className="hw-pipeline-item">
                    <span className="hw-step-id">{step.id}</span>
                    <div className="hw-step-copy">
                      <strong>{step.name}</strong>
                      <span>{step.note}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="hw-card">
              <div className="hw-card-head">
                <span>&gt; ENGINE_SPECS</span>
                <Cpu size={12} aria-hidden="true" />
              </div>
              <dl className="hw-specs">
                <div>
                  <dt>LLM</dt>
                  <dd>gemini-2.5-flash</dd>
                </div>
                <div>
                  <dt>INDEX</dt>
                  <dd>FAISS (CPU)</dd>
                </div>
                <div>
                  <dt>MAX ZIP</dt>
                  <dd>100 MB</dd>
                </div>
                <div>
                  <dt>CHUNKING</dt>
                  <dd>1000 / 200 ovlp</dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* CENTER: Real Front-Facing 3D Translucent Computer + Screen UI */}
          <div className="hw-computer-unit">
            <div className="hw-computer-viewport">
              <Computer3D inspectMode={inspectMode} isBusy={isBusy} />

              {!inspectMode && (
                <div className="hw-screen-overlay">
                  <RepositoryUpload onBusyChange={setIsBusy} />
                </div>
              )}

              {inspectMode && (
                <div className="hw-orbit-hint" role="status">
                  DRAG TO ORBIT 360° · SCROLL TO ZOOM
                </div>
              )}
            </div>
          </div>

          {/* RIGHT RAIL: Supported Languages + Active Sessions */}
          <aside className="hw-side-rail" aria-label="Languages and sessions">
            <div className="hw-card">
              <div className="hw-card-head">
                <span>&gt; SYNTAX_MAP</span>
                <span>{SUPPORTED_EXTS.length}+</span>
              </div>
              <div className="hw-ext-grid">
                {SUPPORTED_EXTS.map((item) => (
                  <span
                    key={item.ext}
                    className={`hw-ext-tag${item.hot ? " is-hot" : ""}`}
                  >
                    {item.ext}
                  </span>
                ))}
              </div>
            </div>

            <div className="hw-card">
              <div className="hw-card-head">
                <span>&gt; ACTIVE_SESSIONS</span>
                <History size={12} aria-hidden="true" />
              </div>
              {activeSessions.length === 0 ? (
                <p className="hw-sessions-empty">
                  No indexed sessions yet. Load a ZIP archive or local folder
                  inside the monitor to begin.
                </p>
              ) : (
                <div className="hw-sessions-list">
                  {activeSessions.map((session) => (
                    <button
                      key={session.session_id}
                      type="button"
                      className="hw-session-row"
                      onClick={() =>
                        navigate(
                          `/repository?session=${encodeURIComponent(session.session_id)}`,
                        )
                      }
                    >
                      <span className="hw-session-name">
                        {session.repository_name}
                      </span>
                      <span className="hw-session-id">
                        {session.session_id.slice(0, 6)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Bottom technical footer with safety-orange trapezoid CTA */}
      <footer className="hw-footer">
        <div className="hw-footer-left">
          <span className="hw-badge-solid">XX1</span>
          <div className="hw-footer-meta">
            <span>MFR - 00 RAG 00001 &nbsp; 2026 &nbsp; FASTAPI + GEMINI + FAISS</span>
            <span>IDENTIFICATION NUMBER - 06746MURPHY010TUX 64</span>
          </div>
        </div>

        <button
          type="button"
          className="hw-trapezoid-cta"
          onClick={() => setInspectMode((prev) => !prev)}
        >
          {inspectMode ? "----OPEN SCREEN----" : "----ORBIT 3D RIG----"}
        </button>

        <div className="hw-footer-right">
          <span>
            {String(activeSessions.length).padStart(4, "0")} / 000003214
          </span>
        </div>
      </footer>
    </main>
  );
}

export default VintageComputer;
