import { useEffect, useState } from "react";
import MurphyWordmark from "../common/MurphyWordmark";
import "./MurphyIntro.css";

interface MurphyIntroProps {
  onComplete: () => void;
}

type IntroPhase = "wireframe" | "fill" | "hold" | "static" | "poweroff" | "done";

type CornerPosition = "tl" | "tr" | "bl" | "br";

function CornerBracket({ position }: { position: CornerPosition }) {
  const isRight = position === "tr" || position === "br";
  const isBottom = position === "bl" || position === "br";

  const transform = `scale(${isRight ? -1 : 1}, ${isBottom ? -1 : 1})`;

  return (
    <div
      className={`intro-corner intro-corner-${position}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 260 280"
        className="intro-corner-svg"
        style={{ transform }}
      >
        {/* Main rounded corner line: vertical end dot → corner → horizontal end dot */}
        <path
          d="M 12 264 L 12 20 Q 12 12 20 12 L 244 12"
          fill="none"
          stroke="#171a16"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* End dots */}
        <circle cx="244" cy="12" r="3.4" fill="#171a16" />
        <circle cx="12" cy="264" r="3.4" fill="#171a16" />

        {/* Horizontal arm: hollow capsule pill + inward tick */}
        <rect
          x="130"
          y="9.2"
          width="36"
          height="5.6"
          rx="2.8"
          fill="#949d7d"
          stroke="#171a16"
          strokeWidth="1.4"
        />
        <line
          x1="148"
          y1="14.8"
          x2="148"
          y2="25"
          stroke="#171a16"
          strokeWidth="1.4"
        />

        {/* Vertical arm: thick solid dark capsule bar + inward tick */}
        <rect
          x="9"
          y="64"
          width="6"
          height="68"
          rx="3"
          fill="#171a16"
        />
        <line
          x1="15"
          y1="98"
          x2="26"
          y2="98"
          stroke="#171a16"
          strokeWidth="1.4"
        />

        {/* Vertical arm: lower hollow capsule pill */}
        <rect
          x="9.2"
          y="168"
          width="5.6"
          height="40"
          rx="2.8"
          fill="#949d7d"
          stroke="#171a16"
          strokeWidth="1.4"
        />
      </svg>

      <span className="intro-coord intro-coord-h">88.2</span>
      <span className="intro-coord intro-coord-v">134.22</span>
    </div>
  );
}

function MurphyIntro({ onComplete }: MurphyIntroProps) {
  const [phase, setPhase] = useState<IntroPhase>("wireframe");

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (prefersReducedMotion) {
      const quickTimer = window.setTimeout(onComplete, 450);
      return () => window.clearTimeout(quickTimer);
    }

    const timers = [
      window.setTimeout(() => setPhase("fill"), 1100),
      window.setTimeout(() => setPhase("hold"), 1850),
      window.setTimeout(() => setPhase("static"), 2550),
      window.setTimeout(() => setPhase("poweroff"), 3020),
      window.setTimeout(() => {
        setPhase("done");
        onComplete();
      }, 3620),
    ];

    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, [onComplete]);

  if (phase === "done") {
    return null;
  }

  return (
    <div
      className={`murphy-intro phase-${phase}`}
      role="dialog"
      aria-label="MURPHY intro animation"
      onClick={onComplete}
    >
      {/* Black backing revealed as the CRT collapses inward */}
      <div className="intro-void" aria-hidden="true" />

      {/* Main broadcast canvas: blueprint drafting grid -> sage fill -> static TV collapse */}
      <div className="intro-screen">
        {/* Warm drafting paper + ruled graph grid (shown during wireframe phase) */}
        <div className="intro-blueprint-bg" aria-hidden="true" />

        {/* Organic film/grain texture */}
        <div className="intro-grain" aria-hidden="true" />

        {/* Subtle analog scanlines */}
        <div className="intro-scanlines" aria-hidden="true" />

        {/* Heavy analog static burst overlay (intensifies during `static` phase) */}
        <div className="intro-static-burst" aria-hidden="true" />
        <div className="intro-hum-bar" aria-hidden="true" />

        {/* Exact 4-corner technical viewfinder borders */}
        <CornerBracket position="tl" />
        <CornerBracket position="tr" />
        <CornerBracket position="bl" />
        <CornerBracket position="br" />

        {/* Center MURPHY wordmark: crisp vector wireframe outlines drawn first,
            then filled cleanly left-to-right with the final two-tone colors */}
        <div className="intro-center">
          <MurphyWordmark className="intro-wordmark-wire" variant="wireframe" />
          <div className="intro-wordmark-fill-clip">
            <MurphyWordmark className="intro-wordmark" />
          </div>
        </div>

        {/* Bright phosphor collapse beam flash */}
        <div className="intro-collapse-line" aria-hidden="true" />
      </div>

      {/* Tiny white center dot fading out on power-off */}
      <div className="intro-poweroff-dot" aria-hidden="true" />

      <button
        type="button"
        className="intro-skip-btn"
        onClick={(event) => {
          event.stopPropagation();
          onComplete();
        }}
      >
        SKIP [CLICK]
      </button>
    </div>
  );
}

export default MurphyIntro;
