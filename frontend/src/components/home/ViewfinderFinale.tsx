import { ArrowUpRight, Sparkles } from "lucide-react";
import computerFront from "../../assets/murphy-crt-front.webp";
import "./ViewfinderFinale.css";

interface ViewfinderFinaleProps {
  /** Global page scroll percentage [0..100] */
  scrollPercent: number;
  latestSessionId?: string | null;
  onTryDemo: () => void;
  onOpenLatest: (sessionId: string) => void;
  onScrollTop: () => void;
  isBusy?: boolean;
}

function ViewfinderFinale({
  scrollPercent,
  latestSessionId,
  onTryDemo,
  onOpenLatest,
  onScrollTop,
  isBusy = false,
}: ViewfinderFinaleProps) {
  const padded = String(Math.round(scrollPercent)).padStart(3, "0");

  return (
    <section
      className="vf-section"
      aria-label="System blueprint finale"
    >
      {/* Full-section technical viewfinder frame mirroring MurphyIntro */}
      <div className="vf-frame">
        <div className="vf-corner vf-tl" aria-hidden="true" />
        <div className="vf-corner vf-tr" aria-hidden="true" />
        <div className="vf-corner vf-bl" aria-hidden="true" />
        <div className="vf-corner vf-br" aria-hidden="true" />

        {/* Live left/right scroll-progress readouts */}
        <span className="vf-readout vf-left" aria-live="off">
          {padded}%
        </span>
        <span className="vf-readout vf-right" aria-live="off">
          {padded}%
        </span>

        {/* Center blueprint ghost of the translucent CRT + terminal launch */}
        <div className="vf-center">
          <div className="vf-blueprint-wrap">
            <img
              src={computerFront}
              alt="MURPHY hardware blueprint silhouette"
              className="vf-blueprint-img"
              draggable={false}
              style={{
                opacity: 0.25 + (scrollPercent / 100) * 0.6,
                transform: `scale(${0.92 + (scrollPercent / 100) * 0.08})`,
              }}
            />
          </div>

          <div className="vf-cta-panel">
            <span className="vf-kicker">&gt; SYSTEM_READY // MURPHY v0.1</span>
            <h2 className="vf-title">SHIP UNDERSTANDING, NOT GUESSES.</h2>
            <p className="vf-copy">
              Upload any repository, explore its architecture flow diagram, and
              stream grounded answers straight from your source lines.
            </p>
            <div className="vf-buttons">
              <button
                type="button"
                className="vf-btn is-primary"
                onClick={onTryDemo}
                disabled={isBusy}
              >
                <Sparkles size={13} aria-hidden="true" />
                {isBusy ? "INDEXING..." : "TRY SAMPLE (MURPHY)"}
              </button>
              {latestSessionId ? (
                <button
                  type="button"
                  className="vf-btn"
                  onClick={() => onOpenLatest(latestSessionId)}
                >
                  OPEN LATEST SESSION
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="vf-btn"
                  onClick={onScrollTop}
                >
                  BACK TO CRT CONSOLE
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ViewfinderFinale;
