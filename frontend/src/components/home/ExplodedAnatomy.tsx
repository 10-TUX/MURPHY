import { useEffect, useRef, useState } from "react";
import layer1Base from "../../assets/exploded-l1-base.webp";
import layer2Pcb from "../../assets/exploded-l2-pcb.webp";
import layer3Crt from "../../assets/exploded-l3-crt.webp";
import layer4Shell from "../../assets/exploded-l4-shell.webp";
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
      "Python AST parser with safe generic fallback, language-aware chunking preserving 1-based line spans, and hybrid BM25 + FAISS retrieval.",
    side: "right",
    topPct: 66,
    tags: ["Hybrid BM25", "FAISS CPU", "1000 / 200 ovlp"],
  },
  {
    id: "ingest",
    code: "LAYER 01",
    title: "REPOSITORY INGESTION",
    subtitle: "Lower Base Chassis · FastAPI",
    detail:
      "Accepts .ZIP archives, local server directories, one-click demo repos, and shallow-cloned public GitHub URLs with persistent disk-backed sessions.",
    side: "left",
    topPct: 86,
    tags: [".ZIP", "Local Path", "GitHub Clone"],
  },
];

// Clean zero-overlap compact stack -> wide exploded CAD positions (% of 324×725).
// Full native scale 1.0 & opacity 1.0 throughout for zero ghosting/artifacts.
const LAYER_TRAVEL = {
  l4: { closed: 10.2, open: -4.2 },
  l3: { closed: 5.0, open: -1.2 },
  l2: { closed: -2.2, open: 1.4 },
  l1: { closed: -6.3, open: 4.0 },
};

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function ExplodedAnatomy() {
  const [activeId, setActiveId] = useState<string>("rag");
  const trackRef = useRef<HTMLElement>(null);
  const l1Ref = useRef<HTMLImageElement>(null);
  const l2Ref = useRef<HTMLImageElement>(null);
  const l3Ref = useRef<HTMLImageElement>(null);
  const l4Ref = useRef<HTMLImageElement>(null);
  const leftColRef = useRef<HTMLDivElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);

  /**
   * Pure GPU-composited scroll-linked unfolding (ZERO React re-renders!).
   * - Desktop (>980px): pins the workstation in a sticky viewport while all 4
   *   hardware layers smoothly separate and side callouts slide outward.
   * - Mobile (<=980px): unfolds naturally as the section scrolls into view.
   */
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const applyProgress = (rawProgress: number) => {
      const p = Math.max(0, Math.min(1, rawProgress));
      // Hold compact across p: 0.00 -> 0.12 so the eye registers it first,
      // then smoothly unfold across p: 0.12 -> 0.72, holding open after.
      const unfold = prefersReduced
        ? 1
        : easeInOutQuad(Math.max(0, Math.min(1, (p - 0.12) / 0.6)));

      const setLayer = (
        el: HTMLImageElement | null,
        travel: { closed: number; open: number },
      ) => {
        if (!el) return;
        const ty = travel.closed + (travel.open - travel.closed) * unfold;
        el.style.transform = `translate3d(0, ${ty.toFixed(2)}%, 0)`;
      };

      setLayer(l4Ref.current, LAYER_TRAVEL.l4);
      setLayer(l3Ref.current, LAYER_TRAVEL.l3);
      setLayer(l2Ref.current, LAYER_TRAVEL.l2);
      setLayer(l1Ref.current, LAYER_TRAVEL.l1);

      // Side callout cards + dots slide cleanly out right as the layers separate
      const cardProgress = prefersReduced
        ? 1
        : easeInOutCubic(Math.max(0, Math.min(1, (unfold - 0.32) / 0.58)));
      const slidePx = ((1 - cardProgress) * 26).toFixed(1);

      if (leftColRef.current) {
        leftColRef.current.style.opacity = cardProgress.toFixed(3);
        leftColRef.current.style.transform = `translate3d(-${slidePx}px, 0, 0)`;
        leftColRef.current.style.pointerEvents = cardProgress > 0.45 ? "auto" : "none";
      }
      if (rightColRef.current) {
        rightColRef.current.style.opacity = cardProgress.toFixed(3);
        rightColRef.current.style.transform = `translate3d(${slidePx}px, 0, 0)`;
        rightColRef.current.style.pointerEvents = cardProgress > 0.45 ? "auto" : "none";
      }
      if (dotsRef.current) {
        dotsRef.current.style.opacity = cardProgress.toFixed(3);
      }
    };

    if (prefersReduced) {
      applyProgress(1);
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const rect = track.getBoundingClientRect();
      const vh = window.innerHeight;
      const isDesktop = window.innerWidth > 980;

      if (isDesktop) {
        // Stay 100% compact until Section 2 locks at the top (rect.top <= 0),
        // then unfold cleanly across the sticky scroll range.
        const scrollable = Math.max(1, rect.height - vh);
        applyProgress(-rect.top / scrollable);
      } else {
        // Mobile: stay compact until near center, then unfold cleanly
        const startTop = vh * 0.42;
        const endTop = -vh * 0.14;
        applyProgress((startTop - rect.top) / Math.max(1, startTop - endTop));
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="murphy-anatomy"
      ref={trackRef}
      className="ea-section"
      aria-label="MURPHY exploded stack anatomy"
    >
      <div className="ea-sticky">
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
          <span className="ea-kicker">&gt; STACK_ANATOMY // SCROLL TO UNFOLD</span>
          <h2 className="ea-title">FOUR LAYERS. ZERO BLACK BOXES.</h2>
        </div>

        <div className="ea-stage">
          {/* Left interactive callouts */}
          <div className="ea-col ea-col-left" ref={leftColRef}>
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

          {/* Center 4-layer scroll-unfolding translucent computer stack */}
          <div className="ea-model-wrap">
            <div className="ea-stack-frame">
              <img
                ref={l1Ref}
                src={layer1Base}
                alt="MURPHY lower chassis base layer"
                className="ea-layer ea-layer-1"
                draggable={false}
              />
              <img
                ref={l2Ref}
                src={layer2Pcb}
                alt="MURPHY mainboard PCB layer"
                className="ea-layer ea-layer-2"
                draggable={false}
              />
              <img
                ref={l3Ref}
                src={layer3Crt}
                alt="MURPHY CRT tube and cassette bay layer"
                className="ea-layer ea-layer-3"
                draggable={false}
              />
              <img
                ref={l4Ref}
                src={layer4Shell}
                alt="MURPHY translucent outer shell layer"
                className="ea-layer ea-layer-4"
                draggable={false}
              />
            </div>

            <div className="ea-dots-layer" ref={dotsRef} aria-hidden="true">
              {LAYERS.map((layer) => (
                <span
                  key={layer.id}
                  className={`ea-axis-dot${activeId === layer.id ? " is-active" : ""}`}
                  style={{ top: `${layer.topPct}%` }}
                />
              ))}
            </div>
          </div>

          {/* Right interactive callouts */}
          <div className="ea-col ea-col-right" ref={rightColRef}>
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
      </div>
    </section>
  );
}

export default ExplodedAnatomy;
