import { useEffect, useRef } from "react";
import "./OrangeCurtain.css";

interface OrangeCurtainProps {
  onTryDemo: () => void;
  onSelectMode: (mode: "zip" | "local" | "github") => void;
  isBusy?: boolean;
}

const MATRIX_GLYPHS = "01{}[]()<>=+-*/;:_#$@defASTragLLM";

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
  { value: "160+", label: "PASSING TESTS" },
  { value: "SSE", label: "LIVE STREAMING" },
  { value: "2x PNG", label: "FLOW EXPORTS" },
];

const OSS_MODULES = [
  {
    code: "01",
    title: "ONE-CLICK ONBOARDING",
    desc: "Auto-extracts setup, run, test, and lint commands from README, package.json, Makefile, CMake, and GitHub CI workflows—exportable as Markdown.",
    tag: "ZERO LLM",
  },
  {
    code: "02",
    title: "MULTI-LANGUAGE FLOW GRAPH",
    desc: "Maps Python, JS/TS, C/C++, Go, Rust, and Java imports into interactive layers with 2-hop blast-radius highlighting and crisp 2× PNG / SVG exports.",
    tag: "6 LANGUAGES",
  },
  {
    code: "03",
    title: "ISSUE → FIX PLANNER",
    desc: "Paste any public GitHub issue URL or bug report to pinpoint target files, detect matching tests, and draft a grounded step-by-step PR checklist.",
    tag: "PR COPILOT",
  },
  {
    code: "04",
    title: "PR / DIFF REVIEWER",
    desc: "Review a GitHub PR link or pasted git diff against the indexed repository—summarizing changes, edge-case risks, and missing test coverage.",
    tag: "DIFF CHECK",
  },
];

const SUPPORTED_LANGS = [
  "Python",
  "TypeScript / JS",
  "C / C++",
  "Go",
  "Rust",
  "Java",
  "Hybrid BM25 + FAISS",
  "Persistent Sessions",
];

/**
 * Full-bleed falling Matrix digital code rain rendered on a single lightweight
 * 1× DPR 2D canvas throttled to ~26 fps (more authentic retro look + much lower
 * CPU/GPU overhead so scroll transitions stay locked at 60–144 fps).
 */
function MatrixRainCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const fontSize = 16;
    const colSpacing = 26;
    const frameIntervalMs = 38; // ~26 fps
    let width = 0;
    let height = 0;
    let drops: number[] = [];
    let speeds: number[] = [];
    let frameId = 0;
    let lastDraw = 0;
    let isRunning = false;

    const contentEl = canvas.parentElement;

    const resize = () => {
      width = contentEl?.clientWidth || window.innerWidth;
      height = contentEl?.clientHeight || window.innerHeight;
      // 1× DPR keeps glyph trails authentic and cuts fill cost by 2.25×–4×
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `700 ${fontSize}px "Courier New", monospace`;
      ctx.textBaseline = "top";
      ctx.fillStyle = "#e8561e";
      ctx.fillRect(0, 0, width, height);

      const cols = Math.ceil(width / colSpacing);
      drops = Array.from(
        { length: cols },
        () => Math.random() * -(height / fontSize) * 1.1,
      );
      speeds = Array.from(
        { length: cols },
        () => 0.65 + Math.random() * 0.9,
      );
    };

    const drawStep = () => {
      // Soft orange veil creates smooth falling trail fade
      ctx.fillStyle = "rgba(232, 86, 30, 0.2)";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "rgba(23, 26, 22, 0.56)";
      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * fontSize;
        if (y > -fontSize && y < height + fontSize) {
          const ch =
            MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
          ctx.fillText(ch, i * colSpacing, y);
        }
        drops[i] += speeds[i];
        if (drops[i] * fontSize > height + 40 && Math.random() > 0.95) {
          drops[i] = -Math.random() * 12;
          speeds[i] = 0.65 + Math.random() * 0.9;
        }
      }
    };

    const loop = (now: number) => {
      if (!isRunning || prefersReduced) return;
      if (now - lastDraw >= frameIntervalMs) {
        lastDraw = now;
        drawStep();
      }
      frameId = window.requestAnimationFrame(loop);
    };

    const syncActive = () => {
      const active = contentEl?.dataset.active === "1";
      if (active && !isRunning) {
        isRunning = true;
        lastDraw = 0;
        if (prefersReduced) {
          drawStep();
        } else {
          frameId = window.requestAnimationFrame(loop);
        }
      } else if (!active && isRunning) {
        isRunning = false;
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    resize();
    // Seed initial columns so the curtain never flashes blank on entry
    for (let s = 0; s < 6; s++) drawStep();
    syncActive();

    const observer = contentEl ? new MutationObserver(syncActive) : null;
    if (observer && contentEl) {
      observer.observe(contentEl, {
        attributes: true,
        attributeFilter: ["data-active"],
      });
    }

    window.addEventListener("resize", resize);

    return () => {
      isRunning = false;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      observer?.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="oc-rain-canvas" aria-hidden="true" />;
}

function OrangeCurtain({
  onTryDemo,
  onSelectMode,
  isBusy = false,
}: OrangeCurtainProps) {
  return (
    <section
      id="murphy-orange-section"
      className="oc-scroll-track"
      aria-label="Capabilities and quick launch"
    >
      {/* Sticky open-source toolkit revealed seamlessly directly behind the rising orange curtain */}
      <div className="oc-under-sticky">
        <div className="oc-under-inner">
          <div className="oc-under-head">
            <span className="oc-under-kicker">&gt; BUILT_FOR_OPEN_SOURCE // WORKFLOW</span>
            <h2 className="oc-under-title">
              FROM FIRST CLONE TO CLEAN PULL REQUEST.
            </h2>
            <p className="oc-under-sub">
              Every tab in MURPHY is designed to help contributors understand
              unfamiliar codebases quickly, check what might break, and ship
              verified changes.
            </p>
          </div>

          <div className="oc-oss-grid">
            {OSS_MODULES.map((mod) => (
              <article key={mod.code} className="oc-oss-card">
                <div className="oc-oss-top">
                  <span className="oc-oss-code">{mod.code}</span>
                  <span className="oc-oss-tag">{mod.tag}</span>
                </div>
                <h3>{mod.title}</h3>
                <p>{mod.desc}</p>
              </article>
            ))}
          </div>

          <div className="oc-lang-strip">
            {SUPPORTED_LANGS.map((lang) => (
              <span key={lang}>{lang}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Shared fixed orange stage so the bottom-up Venetian-blind exit mask
          slices BOTH the solid orange backdrop and the Matrix/CLI layer together,
          revealing the real open-source toolkit directly underneath. */}
      <div className="oc-orange-stage" id="murphy-orange-stage">
        {/* Pure GPU-composited solid trapezoid layer (static clip-path, scaled with transform) */}
        <div
          className="oc-wipe-layer"
          id="murphy-orange-wipe"
          aria-hidden="true"
        />

        {/* Inner content layer — fades in once the orange wipe covers the viewport */}
        <div
          className="oc-content"
          id="murphy-orange-content"
          data-active="0"
        >
          <MatrixRainCanvas />

          {/* Giant kinetic black display marquee */}
          <div className="oc-marquee" aria-hidden="true">
            <div className="oc-marquee-track" id="murphy-orange-marquee">
              <span>ASK MURPHY · TRACE CODE · ZERO GUESSING · </span>
              <span>ASK MURPHY · TRACE CODE · ZERO GUESSING · </span>
            </div>
          </div>

          {/* Floating terminal transcript over full-bleed Matrix rain */}
          <div className="oc-stage">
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
          </div>

          {/* Crisp bottom proof stats & quick launch CTAs */}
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
      </div>
    </section>
  );
}

export default OrangeCurtain;
