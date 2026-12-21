import { useMemo } from "react";
import "./OrangeCurtain.css";

interface OrangeCurtainProps {
  /** Scroll progress in [0, 1] driving the upward orange curtain wipe & internal parallax */
  progress: number;
  onTryDemo: () => void;
  onSelectMode: (mode: "zip" | "local" | "github") => void;
  isBusy?: boolean;
}

const CODE_COLUMNS = [
  "def parse_repo()",
  "AST::FunctionDef",
  "FAISS.similarity",
  "0x4D 0x55 0x52",
  "chunk_overlap=200",
  "yield sse_token",
  "from langchain",
  "embed_documents()",
  "git clone --depth",
  "line_span: 14-42",
  "POST /api/query",
  "HTTP 200 STREAM",
  "router.include()",
  "vector_store.save",
  "config.Settings",
  "01001101 01010101",
  "cite: [src:L1-L8]",
  "barycenter_sort()",
];

const TERMINAL_LINES = [
  { prompt: "$", text: "murphy ingest ./my-repo --parse ast" },
  { prompt: ">", text: "[01] discovered 89 source files (pruned venv/node_modules)" },
  { prompt: ">", text: "[02] parsed python AST + js/ts imports -> 412 chunks" },
  { prompt: ">", text: "[03] indexed FAISS vector store (dim=1536, ready)" },
  { prompt: "$", text: 'murphy ask "where is session cleanup handled?"' },
  { prompt: ">", text: "[cite] app/services/session_service.py:85-96" },
  { prompt: ">", text: "remove_session() pops state, cleans temp dir & index." },
];

const STATS = [
  { value: "30+", label: "CODE EXTENSIONS" },
  { value: "153", label: "PASSING TESTS" },
  { value: "SSE", label: "LIVE STREAMING" },
  { value: "2x PNG", label: "FLOW EXPORTS" },
];

function OrangeCurtain({
  progress,
  onTryDemo,
  onSelectMode,
  isBusy = false,
}: OrangeCurtainProps) {
  // Clamp progress cleanly
  const p = Math.max(0, Math.min(1, progress));
  // Rise smoothly from 100% below viewport to 0% full-bleed takeover
  const translateY = (1 - Math.min(1, p * 1.45)) * 100;
  const marqueeShift = (p - 0.5) * -280;

  const matrixGrid = useMemo(
    () =>
      Array.from({ length: 8 }, (_, colIdx) => ({
        id: colIdx,
        tokens: Array.from(
          { length: 7 },
          (_, rowIdx) => CODE_COLUMNS[(colIdx * 3 + rowIdx) % CODE_COLUMNS.length],
        ),
      })),
    [],
  );

  return (
    <section
      id="murphy-orange-section"
      className="oc-wrapper"
      aria-label="Capabilities and quick launch"
    >
      <div
        className="oc-sticky"
        style={{
          transform: `translateY(${translateY.toFixed(2)}%)`,
        }}
      >
        <div className="oc-grain" aria-hidden="true" />

        {/* Giant kinetic black display marquee */}
        <div className="oc-marquee" aria-hidden="true">
          <div
            className="oc-marquee-track"
            style={{ transform: `translateX(${marqueeShift.toFixed(1)}px)` }}
          >
            <span>ASK MURPHY · TRACE CODE · ZERO GUESSING · </span>
            <span>ASK MURPHY · TRACE CODE · ZERO GUESSING · </span>
          </div>
        </div>

        {/* Codebase-themed middle stage: Matrix token columns + Live Terminal + Coiled Data Cable */}
        <div className="oc-stage">
          <div className="oc-matrix-panel" aria-hidden="true">
            {matrixGrid.map((col) => (
              <div
                key={col.id}
                className="oc-matrix-col"
                style={{
                  animationDuration: `${14 + (col.id % 4) * 3.5}s`,
                  animationDelay: `-${col.id * 1.6}s`,
                }}
              >
                {col.tokens.map((tok, idx) => (
                  <span key={`${col.id}-${idx}`}>{tok}</span>
                ))}
                {col.tokens.map((tok, idx) => (
                  <span key={`${col.id}-b-${idx}`}>{tok}</span>
                ))}
              </div>
            ))}
          </div>

          <div className="oc-terminal-card">
            <div className="oc-terminal-head">
              <span>&gt; MURPHY_CLI // LIVE_TRANSCRIPT</span>
              <span>EXIT 0</span>
            </div>
            <div className="oc-terminal-body">
              {TERMINAL_LINES.map((line, idx) => (
                <div key={idx} className="oc-term-line">
                  <span className="oc-term-prompt">{line.prompt}</span>
                  <span>{line.text}</span>
                </div>
              ))}
              <div className="oc-term-line">
                <span className="oc-term-prompt">$</span>
                <span className="oc-term-cursor" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Signature coiled data-cable SVG nodding to the reference's spring connector */}
          <svg
            viewBox="0 0 120 340"
            className="oc-coil-svg"
            aria-hidden="true"
          >
            <path
              d="M60 8 L60 36 C96 42, 96 64, 60 70 C24 76, 24 98, 60 104 C96 110, 96 132, 60 138 C24 144, 24 166, 60 172 C96 178, 96 200, 60 206 C24 212, 24 234, 60 240 L60 282 L88 282"
              fill="none"
              stroke="#171a16"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="92" cy="282" r="22" fill="#171a16" />
          </svg>
        </div>

        {/* Crisp bottom stats & action bar */}
        <div className="oc-bottom">
          <div className="oc-stats">
            {STATS.map((stat) => (
              <div key={stat.label} className="oc-stat">
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </div>

          <div className="oc-actions">
            <button
              type="button"
              className="oc-btn is-solid"
              onClick={onTryDemo}
              disabled={isBusy}
            >
              {isBusy ? "INDEXING..." : "TRY SAMPLE (MURPHY)"}
            </button>
            <button
              type="button"
              className="oc-btn"
              onClick={() => onSelectMode("zip")}
            >
              UPLOAD .ZIP
            </button>
            <button
              type="button"
              className="oc-btn"
              onClick={() => onSelectMode("github")}
            >
              CLONE GITHUB
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default OrangeCurtain;
