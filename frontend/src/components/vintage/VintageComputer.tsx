import { useEffect, useState, type PointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  Cpu,
  GitBranch,
  History,
  MessageSquare,
  RotateCcw,
  X,
} from "lucide-react";
import MurphyWordmark from "../common/MurphyWordmark";
import RepositoryUpload from "../repository/RepositoryUpload";
import computerFront from "../../assets/murphy-crt-front.webp";
import { deleteSession, getStatus, listSessions } from "../../services/api";
import type { SessionSummary } from "../../types";
import "./VintageComputer.css";

interface VintageComputerProps {
  onReplayIntro?: () => void;
  controlledMode?: "zip" | "local" | "github";
  onModeChange?: (mode: "zip" | "local" | "github") => void;
  onBusyChange?: (busy: boolean) => void;
  hideFooter?: boolean;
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

function VintageComputer({
  onReplayIntro,
  controlledMode,
  onModeChange,
  onBusyChange,
  hideFooter = false,
}: VintageComputerProps) {
  const navigate = useNavigate();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [isBusy, setIsBusy] = useState(false);
  const [screenOn, setScreenOn] = useState(true);
  const [internalMode, setInternalMode] = useState<"zip" | "local" | "github">("zip");
  const uploadMode = controlledMode ?? internalMode;
  const setUploadMode = (nextMode: "zip" | "local" | "github") => {
    setInternalMode(nextMode);
    onModeChange?.(nextMode);
  };
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">(
    "checking",
  );
  const [activeSessions, setActiveSessions] = useState<SessionSummary[]>([]);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    if (!isBusy) return;
    const id = window.setInterval(() => {
      setActiveStage((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 950);
    return () => window.clearInterval(id);
  }, [isBusy]);

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  useEffect(() => {
    let cancelled = false;
    const t0 = performance.now();

    Promise.all([getStatus(), listSessions()])
      .then(([, sessionsRes]) => {
        if (cancelled) return;
        setApiLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
        setApiState("online");
        setActiveSessions(sessionsRes.sessions.filter((s) => s.ready));
      })
      .catch(() => {
        if (cancelled) return;
        setApiLatencyMs(null);
        setApiState("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteSession(sessionId);
      setActiveSessions((prev) =>
        prev.filter((item) => item.session_id !== sessionId),
      );
    } catch {
      // Keep row if delete request failed.
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 4.5).toFixed(2)),
      ry: Number((nx * 5.5).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const focusUploader = () => {
    const screen = document.querySelector<HTMLElement>(".hw-screen-overlay");
    screen?.scrollIntoView({ behavior: "smooth", block: "center" });
    const target = screen?.querySelector<HTMLElement>(
      'input:not([type="hidden"]), [role="button"], button',
    );
    target?.focus();
  };

  return (
    <main className="hw-page">
      <div className="grain-layer" aria-hidden="true" />
      <span className="hw-corner-tick hw-corner-tl" aria-hidden="true" />
      <span className="hw-corner-tick hw-corner-tr" aria-hidden="true" />
      <span className="hw-corner-tick hw-corner-bl" aria-hidden="true" />
      <span className="hw-corner-tick hw-corner-br" aria-hidden="true" />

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
          {onReplayIntro && (
            <button
              type="button"
              className="hw-inspect-toggle"
              onClick={onReplayIntro}
            >
              <RotateCcw size={12} aria-hidden="true" />
              REPLAY INTRO
            </button>
          )}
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
                <span>{isBusy ? `STAGE 0${activeStage + 1}` : "05 STAGES"}</span>
              </div>
              <ol className="hw-pipeline-list">
                {PIPELINE_STEPS.map((step, index) => {
                  const isActiveStage = isBusy && activeStage === index;
                  const isDoneStage = isBusy && index < activeStage;
                  return (
                    <li
                      key={step.id}
                      className={`hw-pipeline-item${isActiveStage ? " is-active" : isDoneStage ? " is-done" : ""}`}
                    >
                      <span className="hw-step-id">{step.id}</span>
                      <div className="hw-step-copy">
                        <strong>{step.name}</strong>
                        <span>{step.note}</span>
                      </div>
                    </li>
                  );
                })}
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
                  <dd>gemini-3.5-flash-lite</dd>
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

          {/* CENTER: Large Dead-Front Photorealistic Translucent Computer */}
          <div
            className="hw-computer-unit"
            onPointerMove={handlePointerMove}
            onPointerLeave={resetTilt}
          >
            <div
              className={`hw-computer-frame${isBusy ? " is-busy" : ""}`}
              style={{
                transform: `perspective(1500px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <img
                src={computerFront}
                alt="Dead-front translucent polycarbonate MURPHY CRT desktop computer with acid-lime cassette deck"
                className="hw-computer-img"
                draggable={false}
              />

              {/* Edge-to-edge interactive CRT screen UI aligned to measured bezel */}
              <div
                className={`hw-screen-overlay${screenOn ? "" : " is-off"}`}
              >
                <div className="hw-screen-scan" aria-hidden="true" />
                <div className="hw-screen-sheen" aria-hidden="true" />
                <div className="hw-screen-inner">
                  <RepositoryUpload
                    onBusyChange={setIsBusy}
                    mode={uploadMode}
                    onModeChange={setUploadMode}
                  />
                </div>
                {!screenOn && (
                  <button
                    type="button"
                    className="hw-screen-standby"
                    onClick={() => setScreenOn(true)}
                  >
                    STANDBY · PRESS ORANGE POWER TO BOOT
                  </button>
                )}
              </div>

              {/* Rotating cassette reel rings (exact measured hub coords) */}
              <svg
                viewBox="0 0 100 100"
                className={`hw-reel hw-reel-left${isBusy ? " is-fast" : screenOn ? " is-idle" : ""}`}
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="rgba(220,242,175,0.45)"
                  strokeWidth="3.2"
                  strokeDasharray="10 10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="22"
                  fill="none"
                  stroke="rgba(166,214,42,0.55)"
                  strokeWidth="2.4"
                  strokeDasharray="6 6"
                />
              </svg>
              <svg
                viewBox="0 0 100 100"
                className={`hw-reel hw-reel-right${isBusy ? " is-fast" : screenOn ? " is-idle" : ""}`}
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="rgba(220,242,175,0.45)"
                  strokeWidth="3.2"
                  strokeDasharray="10 10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="22"
                  fill="none"
                  stroke="rgba(166,214,42,0.55)"
                  strokeWidth="2.4"
                  strokeDasharray="6 6"
                />
              </svg>

              {/* Pulsing hardware LED halo synced to API & indexing state */}
              <span
                className={`hw-led-glow${!screenOn ? " is-off" : isBusy ? " is-busy" : apiState === "offline" ? " is-error" : ""}`}
                aria-hidden="true"
              />

              {/* Real clickable hotspots mapped onto the rendered deck buttons */}
              <button
                type="button"
                className={`hw-deck-btn hw-deck-btn-1${uploadMode === "zip" && screenOn ? " is-active" : ""}`}
                onClick={() => {
                  setScreenOn(true);
                  setUploadMode("zip");
                }}
                title="Switch CRT to .ZIP upload"
                aria-label="Switch CRT to ZIP upload"
              >
                <span className="hw-btn-tip">ZIP</span>
              </button>
              <button
                type="button"
                className={`hw-deck-btn hw-deck-btn-2${uploadMode === "local" && screenOn ? " is-active" : ""}`}
                onClick={() => {
                  setScreenOn(true);
                  setUploadMode("local");
                }}
                title="Switch CRT to Local Path input"
                aria-label="Switch CRT to Local Path input"
              >
                <span className="hw-btn-tip">PATH</span>
              </button>
              <button
                type="button"
                className="hw-deck-btn hw-deck-btn-3"
                onClick={() => onReplayIntro?.()}
                title="Replay MURPHY static-TV intro"
                aria-label="Replay intro animation"
              >
                <span className="hw-btn-tip">INTRO</span>
              </button>
              <button
                type="button"
                className="hw-deck-btn hw-deck-power"
                onClick={() => setScreenOn((prev) => !prev)}
                title={screenOn ? "Power off CRT screen" : "Power on CRT screen"}
                aria-label={screenOn ? "Power off screen" : "Power on screen"}
              >
                <span className="hw-btn-tip">PWR</span>
              </button>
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
                    <div
                      key={session.session_id}
                      className="hw-session-card"
                    >
                      <div className="hw-session-info">
                        <span className="hw-session-name">
                          {session.repository_name}
                        </span>
                        <span className="hw-session-id">
                          {session.session_id.slice(0, 8)}
                        </span>
                      </div>
                      <div className="hw-session-actions">
                        <button
                          type="button"
                          className="hw-session-action"
                          onClick={() =>
                            navigate(
                              `/repository?session=${encodeURIComponent(session.session_id)}`,
                            )
                          }
                        >
                          <MessageSquare size={10} aria-hidden="true" />
                          CHAT
                        </button>
                        <button
                          type="button"
                          className="hw-session-action is-flow"
                          onClick={() =>
                            navigate(
                              `/repository?session=${encodeURIComponent(session.session_id)}&view=flow`,
                            )
                          }
                        >
                          <GitBranch size={10} aria-hidden="true" />
                          FLOW
                        </button>
                        <button
                          type="button"
                          className="hw-session-action is-del"
                          onClick={() => void handleDeleteSession(session.session_id)}
                          aria-label={`Delete session ${session.repository_name}`}
                          title="Delete session"
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Bottom technical footer with safety-orange trapezoid CTA */}
      {!hideFooter && (
      <footer className="hw-footer">
        <div className="hw-footer-left">
          <span className="hw-badge-solid">XX1</span>
          <div className="hw-footer-meta">
            <span>
              MFR - 00 RAG 00001 &nbsp; 2026 &nbsp; FASTAPI + GEMINI + FAISS
            </span>
            <span>IDENTIFICATION NUMBER - 06746MURPHY010TUX 64</span>
          </div>
        </div>

        <button
          type="button"
          className="hw-trapezoid-cta"
          onClick={focusUploader}
        >
          ----LOAD CODEBASE----
        </button>

        <div className="hw-footer-right">
          <span>
            {apiLatencyMs !== null ? `PING ${apiLatencyMs}MS · ` : ""}
            {String(activeSessions.length).padStart(2, "0")} SESSIONS
          </span>
        </div>
      </footer>
      )}
    </main>
  );
}

export default VintageComputer;
