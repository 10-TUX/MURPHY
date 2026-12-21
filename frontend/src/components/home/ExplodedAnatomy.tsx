import { useState } from "react";
import explodedImg from "../../assets/murphy-exploded.webp";
import "./ExplodedAnatomy.css";

interface AnatomyLayer {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  detail: string;
  side: "left" | "right";
  topPct: number;
  tags: string[];
}

const LAYERS: AnatomyLayer[] = [
  {
    id: "ui",
    code: "LAYER 04",
    title: "CRT INTERFACE & FLOW GRAPH",
    subtitle: "Outer Shell · React 19 + Vite",
    detail:
      "Dead-front hardware console, Prism source preview drawer with citation line-highlighting, and interactive 2D architecture flow diagram with SVG & 2× PNG export.",
    side: "right",
    topPct: 16,
    tags: ["React 19", "TypeScript", "SVG / PNG Export"],
  },
  {
    id: "rag",
    code: "LAYER 03",
    title: "RAG & STREAMING LLM ENGINE",
    subtitle: "CRT Core & Media Bay · Gemini",
    detail:
      "Grounded prompt templates enforce strict line-range citations, streaming tokens live over Server-Sent Events (SSE) with conversation history per session.",
    side: "left",
    topPct: 42,
    tags: ["SSE Stream", "gemini-3.5-flash-lite", "Citations"],
  },
  {
    id: "index",
    code: "LAYER 02",
    title: "PARSER, CHUNKER & VECTOR INDEX",
    subtitle: "Mainboard PCB · AST + FAISS",
    detail:
      "Python AST parser with safe generic fallback, language-aware chunking (JS/TS/Py/etc.) preserving 1-based line spans, and local/Gemini embeddings stored in FAISS.",
    side: "right",
    topPct: 66,
    tags: ["Python AST", "FAISS CPU", "1000 / 200 ovlp"],
  },
  {
    id: "ingest",
    code: "LAYER 01",
    title: "REPOSITORY INGESTION",
    subtitle: "Lower Base Chassis · FastAPI",
    detail:
      "Accepts .ZIP archives (zip-slip safe + 100 MB cap), local server directories, one-click demo repos, and shallow-cloned public GitHub URLs with full workspace cleanup.",
    side: "left",
    topPct: 86,
    tags: [".ZIP", "Local Path", "GitHub Clone"],
  },
];

function ExplodedAnatomy() {
  const [activeId, setActiveId] = useState<string>("rag");

  return (
    <section
      id="murphy-anatomy"
      className="ea-section"
      aria-label="MURPHY exploded stack anatomy"
    >
      {/* Subtle oversized background typography for editorial depth */}
      <div className="ea-bg-type" aria-hidden="true">
        <div className="ea-bg-row">
          <span>ARCHITECTURE · ANATOMY · STACK · </span>
          <span>ARCHITECTURE · ANATOMY · STACK · </span>
        </div>
        <div className="ea-bg-row is-reverse">
          <span>PARSE · CHUNK · EMBED · STREAM · </span>
          <span>PARSE · CHUNK · EMBED · STREAM · </span>
        </div>
      </div>

      <div className="ea-header">
        <span className="ea-kicker">&gt; STACK_ANATOMY // EXPLODED VIEW</span>
        <h2 className="ea-title">FOUR LAYERS. ZERO BLACK BOXES.</h2>
      </div>

      <div className="ea-stage">
        {/* Left interactive callouts */}
        <div className="ea-col ea-col-left">
          {LAYERS.filter((l) => l.side === "left").map((layer) => {
            const active = activeId === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                className={`ea-card ea-card-left${active ? " is-active" : ""}`}
                style={{ top: `${layer.topPct}%` }}
                onMouseEnter={() => setActiveId(layer.id)}
                onFocus={() => setActiveId(layer.id)}
                onClick={() => setActiveId(layer.id)}
              >
                <div className="ea-card-head">
                  <span className="ea-code">{layer.code}</span>
                  <span className="ea-sub">{layer.subtitle}</span>
                </div>
                <strong className="ea-card-title">{layer.title}</strong>
                <p className="ea-card-detail">{layer.detail}</p>
                <div className="ea-tags">
                  {layer.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                <span className="ea-leader ea-leader-right" aria-hidden="true">
                  <i />
                </span>
              </button>
            );
          })}
        </div>

        {/* Center Blender-style exploded isometric translucent computer */}
        <div className="ea-model-wrap">
          <img
            src={explodedImg}
            alt="Exploded isometric technical diagram of MURPHY translucent CRT computer"
            className="ea-model-img"
            draggable={false}
          />
          {LAYERS.map((layer) => (
            <span
              key={layer.id}
              className={`ea-axis-dot${activeId === layer.id ? " is-active" : ""}`}
              style={{ top: `${layer.topPct}%` }}
              aria-hidden="true"
            />
          ))}
        </div>

        {/* Right interactive callouts */}
        <div className="ea-col ea-col-right">
          {LAYERS.filter((l) => l.side === "right").map((layer) => {
            const active = activeId === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                className={`ea-card ea-card-right${active ? " is-active" : ""}`}
                style={{ top: `${layer.topPct}%` }}
                onMouseEnter={() => setActiveId(layer.id)}
                onFocus={() => setActiveId(layer.id)}
                onClick={() => setActiveId(layer.id)}
              >
                <span className="ea-leader ea-leader-left" aria-hidden="true">
                  <i />
                </span>
                <div className="ea-card-head">
                  <span className="ea-code">{layer.code}</span>
                  <span className="ea-sub">{layer.subtitle}</span>
                </div>
                <strong className="ea-card-title">{layer.title}</strong>
                <p className="ea-card-detail">{layer.detail}</p>
                <div className="ea-tags">
                  {layer.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default ExplodedAnatomy;
