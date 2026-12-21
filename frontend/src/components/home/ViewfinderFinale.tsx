import { ArrowUpRight, Sparkles } from "lucide-react";
import MurphyWordmark from "../common/MurphyWordmark";
import "./ViewfinderFinale.css";

interface ViewfinderFinaleProps {
  latestSessionId?: string | null;
  onTryDemo: () => void;
  onOpenLatest: (sessionId: string) => void;
  onScrollTop: () => void;
  isBusy?: boolean;
}

function ViewfinderFinale({
  latestSessionId,
  onTryDemo,
  onOpenLatest,
  onScrollTop,
  isBusy = false,
}: ViewfinderFinaleProps) {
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

        {/* Live left/right scroll-progress readouts updated directly via DOM refs */}
        <span className="vf-readout vf-left" data-scroll-pct aria-live="off">
          100%
        </span>
        <span className="vf-readout vf-right" data-scroll-pct aria-live="off">
          100%
        </span>

        {/* Clean centered closing statement (no duplicate computer image!) */}
        <div className="vf-center-clean">
          <MurphyWordmark className="vf-wordmark" />
          <span className="vf-kicker">&gt; SYSTEM_READY // MURPHY v0.1</span>
          <h2 className="vf-title">SHIP UNDERSTANDING, NOT GUESSES.</h2>
          <p className="vf-copy">
            Upload any repository, explore its interactive architecture flow
            diagram, and stream grounded answers straight from your source lines.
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
    </section>
  );
}

export default ViewfinderFinale;
