import { useState, type PointerEvent } from "react";
import MurphyWordmark from "../common/MurphyWordmark";
import RepositoryUpload from "../repository/RepositoryUpload";
import computerRender from "../../assets/murphy-3d-computer.webp";
import "./VintageComputer.css";

interface VintageComputerProps {
  onReplayIntro?: () => void;
}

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

function VintageComputer({ onReplayIntro }: VintageComputerProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 10).toFixed(2)),
      ry: Number((px * 12).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const focusUploader = () => {
    const uploader = document.getElementById("murphy-upload-console");
    if (uploader) {
      uploader.scrollIntoView({ behavior: "smooth", block: "center" });
      const firstFocusable = uploader.querySelector<HTMLElement>(
        'input:not([type="hidden"]), [role="button"], button',
      );
      firstFocusable?.focus();
    }
  };

  return (
    <main className="hw-page">
      <div className="grain-layer" aria-hidden="true" />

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
            <span className="hw-live-dot" aria-hidden="true" />
            <span>RAG READY</span>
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
          <div className="hw-meta-block hw-align-right">
            <span>TYPE 1 · FAISS VECTOR INDEX</span>
            <span className="hw-mini-stars" aria-hidden="true">
              ✦ ✦ ✦
            </span>
          </div>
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

      {/* Main hero stage: giant condensed marquee behind 3D render + uploader */}
      <section className="hw-stage">
        <div className="hw-marquee" aria-hidden="true">
          <div className="hw-marquee-track">
            <span>INDEX THE CODEBASE · ASK ANYTHING · TRACE EVERY LINE · </span>
            <span>INDEX THE CODEBASE · ASK ANYTHING · TRACE EVERY LINE · </span>
          </div>
        </div>

        <div className="hw-hero-grid">
          <div
            className="hw-hardware-stage"
            onPointerMove={handlePointerMove}
            onPointerLeave={resetTilt}
          >
            <div
              className="hw-hardware-tilt"
              style={{
                transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <img
                src={computerRender}
                alt="Translucent retro-futuristic MURPHY 3D computer with acid-lime polycarbonate internals"
                className="hw-hardware-img"
                draggable={false}
              />
            </div>
            <div className="hw-hardware-shadow" aria-hidden="true" />
          </div>

          <div id="murphy-upload-console" className="hw-upload-dock">
            <RepositoryUpload />
          </div>
        </div>
      </section>

      {/* Bottom technical footer with safety-orange trapezoid CTA */}
      <footer className="hw-footer">
        <div className="hw-footer-left">
          <span className="hw-badge-solid">XX1</span>
          <div className="hw-footer-meta">
            <span>MFR - 00 RAG 00001 &nbsp; 2026 &nbsp; FASTAPI + GEMINI + FAISS</span>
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
          <span>0000000003214</span>
        </div>
      </footer>
    </main>
  );
}

export default VintageComputer;
