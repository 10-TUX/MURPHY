import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import MurphyIntro from "../components/intro/MurphyIntro";
import VintageComputer from "../components/vintage/VintageComputer";
import ExplodedAnatomy from "../components/home/ExplodedAnatomy";
import OrangeCurtain from "../components/home/OrangeCurtain";
import ViewfinderFinale from "../components/home/ViewfinderFinale";
import { listSessions, loadDemoRepository } from "../services/api";

const INTRO_STORAGE_KEY = "murphy_intro_seen";

function HomePage() {
  const navigate = useNavigate();
  const orangeRef = useRef<HTMLDivElement>(null);

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(INTRO_STORAGE_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [uploadMode, setUploadMode] = useState<"zip" | "local" | "github">("zip");
  const [isBusy, setIsBusy] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [orangeProgress, setOrangeProgress] = useState(0);
  const [latestSessionId, setLatestSessionId] = useState<string | null>(null);
  const [sessionCount, setSessionCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listSessions()
      .then((res) => {
        if (cancelled) return;
        const ready = res.sessions.filter((s) => s.ready);
        setSessionCount(ready.length);
        setLatestSessionId(ready[ready.length - 1]?.session_id ?? null);
      })
      .catch(() => {
        // Offline backend leaves footer clean.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (window.scrollY / maxScroll) * 100));
      setScrollPercent(pct);

      const orangeEl = orangeRef.current;
      if (orangeEl) {
        const rect = orangeEl.getBoundingClientRect();
        const travel = Math.max(1, rect.height - window.innerHeight);
        // Progress goes 0 as top enters viewport → 1 as sticky finishes
        const raw = (window.innerHeight - rect.top) / (travel + window.innerHeight * 0.4);
        setOrangeProgress(Math.max(0, Math.min(1, raw)));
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

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      // Ignore storage restrictions.
    }
    setShowIntro(false);
  }, []);

  const scrollToUploader = useCallback((mode?: "zip" | "local" | "github") => {
    if (mode) setUploadMode(mode);
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(
        ".hw-screen-overlay input:not([type='hidden']), .hw-screen-overlay [role='button']",
      );
      target?.focus();
    }, 350);
  }, []);

  const handleTryDemo = useCallback(async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await loadDemoRepository();
      navigate(
        `/repository?session=${encodeURIComponent(res.session_id)}`,
        { state: { upload: res } },
      );
    } catch {
      scrollToUploader("zip");
    } finally {
      setIsBusy(false);
    }
  }, [isBusy, navigate, scrollToUploader]);

  return (
    <div className="hp-scroll-root">
      {/* Section 1: Dead-front CRT workstation hero */}
      <VintageComputer
        onReplayIntro={() => setShowIntro(true)}
        controlledMode={uploadMode}
        onModeChange={setUploadMode}
        onBusyChange={setIsBusy}
        hideFooter
      />

      {/* Section 2: Exploded 4-layer isometric stack anatomy */}
      <ExplodedAnatomy />

      {/* Section 3: Full-bleed safety-orange scroll-up curtain (code/terminal theme) */}
      <div ref={orangeRef}>
        <OrangeCurtain
          progress={orangeProgress}
          onTryDemo={() => void handleTryDemo()}
          onSelectMode={scrollToUploader}
          isBusy={isBusy}
        />
      </div>

      {/* Section 4: 4-corner technical viewfinder blueprint finale */}
      <ViewfinderFinale
        scrollPercent={scrollPercent}
        latestSessionId={latestSessionId}
        onTryDemo={() => void handleTryDemo()}
        onOpenLatest={(sid) =>
          navigate(`/repository?session=${encodeURIComponent(sid)}`)
        }
        onScrollTop={() => scrollToUploader()}
        isBusy={isBusy}
      />

      {/* Persistent fixed bottom HUD footer (matches reference video) */}
      <footer className="hp-fixed-hud" aria-label="MURPHY system bar">
        <div className="hp-hud-left">
          <span className="hw-badge-solid">XX1</span>
          <div className="hw-footer-meta">
            <span>
              MFR - 00 RAG 00001 &nbsp; 2026 &nbsp; FASTAPI + GEMINI + FAISS
            </span>
            <span>IDENTIFICATION NUMBER - 06746MURPHY010TUX 64</span>
          </div>
        </div>

        <button
          type="button"
          className="hw-trapezoid-cta"
          onClick={() => scrollToUploader()}
        >
          ----LOAD CODEBASE----
        </button>

        <div className="hp-hud-right">
          <span>
            {String(sessionCount).padStart(2, "0")} SESSIONS ·{" "}
            {String(Math.round(scrollPercent)).padStart(3, "0")}%
          </span>
        </div>
      </footer>

      {showIntro && <MurphyIntro onComplete={handleIntroComplete} />}

      {!showIntro && (
        <button
          type="button"
          onClick={() => setShowIntro(true)}
          title="Replay MURPHY intro animation"
          className="hw-intro-replay"
        >
          <RotateCcw size={11} aria-hidden="true" />
          INTRO
        </button>
      )}
    </div>
  );
}

export default HomePage;
