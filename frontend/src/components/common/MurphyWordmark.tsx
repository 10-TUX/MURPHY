interface MurphyWordmarkProps {
  className?: string;
  compact?: boolean;
  /** When "wireframe", renders thin blueprint outlines with vector anchor nodes. */
  variant?: "filled" | "wireframe";
}

// Bezier drafting anchor points placed at letter corners/curves for the intro blueprint
const BLUEPRINT_NODES: Array<[number, number]> = [
  [132, 90], [244, 82], [244, 198], [212, 134], [200, 172], [176, 134], [164, 198], [132, 190],
  [258, 90], [290, 90], [290, 156], [316, 156], [316, 82], [348, 174], [324, 198], [258, 174],
  [362, 90], [428, 82], [452, 106], [438, 148], [454, 176], [420, 190], [394, 158], [394, 108],
  [468, 90], [532, 82], [556, 106], [556, 134], [532, 158], [500, 198], [500, 108], [526, 126],
  [570, 90], [602, 126], [628, 126], [660, 90], [660, 190], [628, 154], [602, 154], [570, 190],
  [674, 90], [706, 116], [736, 116], [768, 90], [768, 126], [737, 156], [737, 198], [674, 126],
];

/**
 * Custom vector wordmark inspired by chunky two-tone Y2K/90s stencil lettering
 * with unified dark contour, down-left extrusion shadow, tilted orbital swooshes,
 * and floating spheres. Shared across Intro, HomePage, and RepositoryPage.
 */
function MurphyWordmark({
  className = "",
  compact = false,
  variant = "filled",
}: MurphyWordmarkProps) {
  const gradientId = compact ? "murphyTwoToneCompact" : "murphyTwoToneHero";

  const letters = (
    <g>
      {/* M — chunky flat-top block M */}
      <path d="M132 90 Q132 82 140 82 L236 82 Q244 82 244 90 L244 190 Q244 198 236 198 L220 198 Q212 198 212 190 L212 134 Q212 126 206 126 Q200 126 200 134 L200 172 Q200 180 192 180 L184 180 Q176 180 176 172 L176 134 Q176 126 170 126 Q164 126 164 134 L164 190 Q164 198 156 198 L140 198 Q132 198 132 190 Z" />

      {/* U — bold rounded-bottom block U */}
      <path d="M258 90 Q258 82 266 82 L282 82 Q290 82 290 90 L290 156 Q290 166 300 166 L306 166 Q316 166 316 156 L316 90 Q316 82 324 82 L340 82 Q348 82 348 90 L348 174 Q348 198 324 198 L282 198 Q258 198 258 174 Z" />

      {/* R — chunky block R */}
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
      <path d="M570 90 Q570 82 578 82 L594 82 Q602 82 602 90 L602 126 L628 126 L628 90 Q628 82 636 82 L652 82 Q660 82 660 90 L660 190 Q660 198 652 198 L636 198 Q628 198 628 190 L628 154 L602 154 L602 190 Q602 198 594 198 L578 198 Q570 198 570 190 Z" />

      {/* Y — chunky Y with wide rounded upper forks */}
      <path d="M674 90 Q674 82 682 82 L698 82 Q706 82 706 90 L706 116 Q706 128 718 128 L724 128 Q736 128 736 116 L736 90 Q736 82 744 82 L760 82 Q768 82 768 90 L768 126 Q768 152 742 156 L737 156 L737 190 Q737 198 729 198 L713 198 Q705 198 705 190 L705 156 L700 156 Q674 152 674 126 Z" />
    </g>
  );

  if (variant === "wireframe") {
    return (
      <svg
        viewBox="0 0 900 280"
        className={className}
        aria-hidden="true"
      >
        {/* Drafting guide lines & metric rails */}
        <g className="bp-guides" stroke="rgba(122, 42, 26, 0.3)" strokeWidth="1">
          <line x1="20" y1="140" x2="880" y2="140" />
          <line x1="450" y1="8" x2="450" y2="272" />
          <line x1="90" y1="82" x2="810" y2="82" strokeDasharray="5 5" />
          <line x1="90" y1="198" x2="810" y2="198" strokeDasharray="5 5" />
          <line x1="90" y1="140" x2="810" y2="140" strokeDasharray="2 6" />
          <circle cx="158" cy="140" r="98" fill="none" strokeDasharray="4 4" />
          <circle cx="742" cy="140" r="98" fill="none" strokeDasharray="4 4" />
        </g>

        {/* Orbital swoosh outlines */}
        <g
          className="bp-stroke-orbits"
          fill="none"
          stroke="#7a2a1a"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g transform="translate(158 140) rotate(40)">
            <path pathLength="1" d="M -98 0 C -92 -40, 82 -44, 102 0 C 86 -24, -74 -22, -98 0 Z" />
            <path pathLength="1" d="M -98 0 C -84 44, 86 42, 102 0 C 80 28, -72 30, -98 0 Z" />
          </g>
          <g transform="translate(742 140) rotate(-40)">
            <path pathLength="1" d="M -102 0 C -82 -44, 92 -40, 98 0 C 74 -22, -86 -24, -102 0 Z" />
            <path pathLength="1" d="M -102 0 C -86 42, 84 44, 98 0 C 72 30, -80 28, -102 0 Z" />
          </g>
        </g>

        {/* Subtle extrusion ghost outline */}
        <g
          className="bp-stroke-extrude"
          transform="translate(-7, 7)"
          fill="none"
          stroke="rgba(122, 42, 26, 0.25)"
          strokeWidth="1"
          strokeDasharray="3 3"
        >
          {letters}
        </g>

        {/* Crisp drawn vector letter outlines */}
        <g
          className="bp-stroke-letters"
          fill="none"
          stroke="#7a2a1a"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path pathLength="1" d="M132 90 Q132 82 140 82 L236 82 Q244 82 244 90 L244 190 Q244 198 236 198 L220 198 Q212 198 212 190 L212 134 Q212 126 206 126 Q200 126 200 134 L200 172 Q200 180 192 180 L184 180 Q176 180 176 172 L176 134 Q176 126 170 126 Q164 126 164 134 L164 190 Q164 198 156 198 L140 198 Q132 198 132 190 Z" />
          <path pathLength="1" d="M258 90 Q258 82 266 82 L282 82 Q290 82 290 90 L290 156 Q290 166 300 166 L306 166 Q316 166 316 156 L316 90 Q316 82 324 82 L340 82 Q348 82 348 90 L348 174 Q348 198 324 198 L282 198 Q258 198 258 174 Z" />
          <path pathLength="1" d="M362 90 Q362 82 370 82 L428 82 Q452 82 452 106 L452 126 Q452 142 438 148 Q454 156 454 176 L454 190 Q454 198 446 198 L428 198 Q420 198 420 190 L420 170 Q420 158 408 158 L394 158 L394 190 Q394 198 386 198 L370 198 Q362 198 362 190 Z M394 108 L394 132 L416 132 Q422 132 422 126 L422 114 Q422 108 416 108 Z" />
          <path pathLength="1" d="M468 90 Q468 82 476 82 L532 82 Q556 82 556 106 L556 134 Q556 158 532 158 L500 158 L500 190 Q500 198 492 198 L476 198 Q468 198 468 190 Z M500 108 L500 132 L520 132 Q526 132 526 126 L526 114 Q526 108 520 108 Z" />
          <path pathLength="1" d="M570 90 Q570 82 578 82 L594 82 Q602 82 602 90 L602 126 L628 126 L628 90 Q628 82 636 82 L652 82 Q660 82 660 90 L660 190 Q660 198 652 198 L636 198 Q628 198 628 190 L628 154 L602 154 L602 190 Q602 198 594 198 L578 198 Q570 198 570 190 Z" />
          <path pathLength="1" d="M674 90 Q674 82 682 82 L698 82 Q706 82 706 90 L706 116 Q706 128 718 128 L724 128 Q736 128 736 116 L736 90 Q736 82 744 82 L760 82 Q768 82 768 90 L768 126 Q768 152 742 156 L737 156 L737 190 Q737 198 729 198 L713 198 Q705 198 705 190 L705 156 L700 156 Q674 152 674 126 Z" />
        </g>

        {/* Sphere wireframe circles */}
        <g className="bp-stroke-orbits" fill="none" stroke="#7a2a1a" strokeWidth="1.5">
          <circle pathLength="1" cx="110" cy="68" r="8.5" />
          <circle pathLength="1" cx="95" cy="82" r="3.6" />
          <circle pathLength="1" cx="136" cy="212" r="4.8" />
          <circle pathLength="1" cx="790" cy="68" r="8.5" />
          <circle pathLength="1" cx="805" cy="82" r="3.6" />
          <circle pathLength="1" cx="814" cy="186" r="9.5" />
        </g>

        {/* Tiny Bezier vector anchor squares matching drafting reference */}
        <g className="bp-nodes" fill="#f4f2e8" stroke="#7a2a1a" strokeWidth="1.3">
          {BLUEPRINT_NODES.map(([cx, cy], idx) => (
            <rect key={idx} x={cx - 2.6} y={cy - 2.6} width="5.2" height="5.2" />
          ))}
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 900 280"
      className={className}
      role="img"
      aria-label="MURPHY"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7f886b" />
          <stop offset="47%" stopColor="#7f886b" />
          <stop offset="47.1%" stopColor="#b0b897" />
          <stop offset="100%" stopColor="#b0b897" />
        </linearGradient>
      </defs>

      {/* Orbital crescent rings */}
      <g className="intro-orbits">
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

      {/* Down-left extrusion backing */}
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

      {/* Heavy outer contour */}
      <g
        fill="#171a16"
        stroke="#171a16"
        strokeWidth="18"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {letters}
      </g>

      {/* Two-tone sage fill */}
      <g fill={`url(#${gradientId})`}>{letters}</g>

      {/* Floating spheres */}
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

export default MurphyWordmark;
