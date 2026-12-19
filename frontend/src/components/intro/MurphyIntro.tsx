import { useEffect, useState } from "react";
import "./MurphyIntro.css";

interface MurphyIntroProps {
  onComplete: () => void;
}

type IntroPhase = "enter" | "hold" | "static" | "poweroff" | "done";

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

/**
 * Custom vector wordmark inspired by chunky two-tone Y2K/90s stencil lettering
 * with unified dark contour, down-left extrusion shadow, tilted orbital swooshes,
 * and floating spheres.
 */
function MurphyWordmark() {
  const letters = (
    <g>
      {/* M — chunky flat-top block M with shorter center prong for crisp readability */}
      <path
        d="M132 90 Q132 82 140 82 L236 82 Q244 82 244 90 L244 190 Q244 198 236 198 L220 198 Q212 198 212 190 L212 134 Q212 126 206 126 Q200 126 200 134 L200 172 Q200 180 192 180 L184 180 Q176 180 176 172 L176 134 Q176 126 170 126 Q164 126 164 134 L164 190 Q164 198 156 198 L140 198 Q132 198 132 190 Z"
      />

      {/* U — bold rounded-bottom block U */}
      <path
        d="M258 90 Q258 82 266 82 L282 82 Q290 82 290 90 L290 156 Q290 166 300 166 L306 166 Q316 166 316 156 L316 90 Q316 82 324 82 L340 82 Q348 82 348 90 L348 174 Q348 198 324 198 L282 198 Q258 198 258 174 Z"
      />

      {/* R — chunky block R with narrow upper counter and flared lower leg */}
      <path
        fillRule="evenodd"
        d="M362 90 Q362 82 370 82 L428 82 Q452 82 452 106 L452 126 Q452 142 438 148 Q454 156 454 176 L454 190 Q454 198 446 198 L428 198 Q420 198 420 190 L420 170 Q420 158 408 158 L394 158 L394 190 Q394 198 386 198 L370 198 Q362 198 362 190 Z M394 108 L394 132 L416 132 Q422 132 422 126 L422 114 Q422 108 416 108 Z"
      />

      {/* P — chunky rounded-bowl block P */}
      <path
        fillRule="evenodd"
        d="M468 90 Q468 82 476 82 L532 82 Q556 82 556 106 L556 134 Q556 158 532 158 L500 158 L500 190 Q500 198 492 198 L476 198 Q468 198 468 190 Z M500 108 L500 132 L520 132 Q526 132 526 126 L526 114 Q526 108 520 108 Z"
      />

      {/* H — bold balanced block H */}
      <path
        d="M570 90 Q570 82 578 82 L594 82 Q602 82 602 90 L602 126 L628 126 L628 90 Q628 82 636 82 L652 82 Q660 82 660 90 L660 190 Q660 198 652 198 L636 198 Q628 198 628 190 L628 154 L602 154 L602 190 Q602 198 594 198 L578 198 Q570 198 570 190 Z"
      />

      {/* Y — chunky Y with wide rounded upper forks and centered stem */}
      <path
        d="M674 90 Q674 82 682 82 L698 82 Q706 82 706 90 L706 116 Q706 128 718 128 L724 128 Q736 128 736 116 L736 90 Q736 82 744 82 L760 82 Q768 82 768 90 L768 126 Q768 152 742 156 L737 156 L737 190 Q737 198 729 198 L713 198 Q705 198 705 190 L705 156 L700 156 Q674 152 674 126 Z"
      />
    </g>
  );

  return (
    <svg
      viewBox="0 0 900 280"
      className="intro-wordmark"
      role="img"
      aria-label="MURPHY"
    >
      <defs>
        {/* Two-tone horizontal split matching the sage reference */}
        <linearGradient id="murphyTwoTone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7f886b" />
          <stop offset="47%" stopColor="#7f886b" />
          <stop offset="47.1%" stopColor="#b0b897" />
          <stop offset="100%" stopColor="#b0b897" />
        </linearGradient>
      </defs>

      {/* Orbital crescent rings (rear arcs) */}
      <g className="intro-orbits">
        {/* Left tilted swoosh */}
        <g transform="translate(158 140) rotate(40)">
          <path
            d="M -98 0 C -92 -40, 82 -44, 102 0 C 86 -24, -74 -22, -98 0 Z"
            fill="#171a16"
          />
          <path
            d="M -98 0 C -84 44, 86 42, 102 0 C 80 28, -72 30, -98 0 Z"
            fill="#171a16"
          />
        </g>

        {/* Right tilted swoosh (mirrored) */}
        <g transform="translate(742 140) rotate(-40)">
          <path
            d="M -102 0 C -82 -44, 92 -40, 98 0 C 74 -22, -86 -24, -102 0 Z"
            fill="#171a16"
          />
          <path
            d="M -102 0 C -86 42, 84 44, 98 0 C 72 30, -80 28, -102 0 Z"
            fill="#171a16"
          />
        </g>
      </g>

      {/* Unified heavy dark backing extrusion (down-left offset) */}
      <g
        transform="translate(-7, 7)"
        fill="#171a16"
        stroke="#171a16"
        strokeWidth="22"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {letters}
      </g>

      {/* Unified thick outer contour */}
      <g
        fill="#171a16"
        stroke="#171a16"
        strokeWidth="18"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {letters}
      </g>

      {/* Two-tone sage letter fills */}
      <g fill="url(#murphyTwoTone)">{letters}</g>

      {/* Floating orbital spheres (left & right clusters) */}
      <g className="intro-spheres" fill="#171a16">
        <circle cx="110" cy="68" r="8.5" />
        <circle cx="95" cy="82" r="3.6" />
        <circle cx="136" cy="212" r="4.8" />

        <circle cx="790" cy="68" r="8.5" />
        <circle cx="805" cy="82" r="3.6" />
        <circle cx="814" cy="186" r="9.5" />
      </g>
    </svg>
  );
}

function MurphyIntro({ onComplete }: MurphyIntroProps) {
  const [phase, setPhase] = useState<IntroPhase>("enter");

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (prefersReducedMotion) {
      const quickTimer = window.setTimeout(onComplete, 450);
      return () => window.clearTimeout(quickTimer);
    }

    const timers = [
      window.setTimeout(() => setPhase("hold"), 750),
      window.setTimeout(() => setPhase("static"), 2150),
      window.setTimeout(() => setPhase("poweroff"), 2600),
      window.setTimeout(() => {
        setPhase("done");
        onComplete();
      }, 3200),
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

      {/* Main sage broadcast canvas that collapses like an old TV */}
      <div className="intro-screen">
        {/* Organic film/grain texture */}
        <div className="intro-grain" aria-hidden="true" />

        {/* Subtle analog scanlines */}
        <div className="intro-scanlines" aria-hidden="true" />

        {/* Heavy static burst overlay (intensifies during `static` phase) */}
        <div className="intro-static-burst" aria-hidden="true" />
        <div className="intro-hum-bar" aria-hidden="true" />

        {/* Exact 4-corner technical viewfinder borders */}
        <CornerBracket position="tl" />
        <CornerBracket position="tr" />
        <CornerBracket position="bl" />
        <CornerBracket position="br" />

        {/* Center MURPHY wordmark */}
        <div className="intro-center">
          <MurphyWordmark />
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
