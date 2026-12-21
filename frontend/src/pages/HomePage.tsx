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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function HomePage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const orangeTrackRef = useRef<HTMLDivElement>(null);
  const hudPctRef = useRef<HTMLSpanElement>(null);

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(INTRO_STORAGE_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [uploadMode, setUploadMode] = useState<"zip" | "local" | "github">("zip");
  const [isBusy, setIsBusy] = useState(false);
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

  /**
   * ZERO React re-renders during scroll!
   * Updates CSS custom properties and percentage text nodes directly inside
   * requestAnimationFrame for silky-smooth 60fps choreography:
   *   1) Orange bottom-center trapezoid morphs/expands to fill the full screen
   *   2) Holds full-bleed with falling Matrix code rain & CLI transcript
   *   3) Slides smoothly upward off-screen revealing the Viewfinder Finale
   */
  useEffect(() => {
    let rafId = 0;
    let lastPct = -1;
    const root = rootRef.current;
    const track = orangeTrackRef.current;
    if (!root || !track) return;

    const curtain = document.getElementById("murphy-orange-curtain");
    const pctEls = Array.from(root.querySelectorAll<HTMLElement>("[data-scroll-pct]"));

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / maxScroll) * 100)));
      if (pct !== lastPct) {
        lastPct = pct;
        const padded = `${String(pct).padStart(3, "0")}%`;
        if (hudPctRef.current) {
          hudPctRef.current.textContent = padded;
        }
        for (const el of pctEls) {
          el.textContent = padded;
        }
      }

      const rect = track.getBoundingClientRect();
      const vh = window.innerHeight;
      // Normalized progress across the orange scroll section:
      //   p = 0.00 -> orange track top touches bottom of viewport
      //   p = 0.35 -> trapezoid finishes expanding to 100% fullscreen
      //   p = 0.72 -> begins sliding cleanly up off the screen
      //   p = 1.00 -> completely exited above viewport, revealing Viewfinder Finale
      const totalSpan = Math.max(1, rect.height + vh * 0.15);
      const p = Math.max(0, Math.min(1, (vh - rect.top) / totalSpan));

      if (p <= 0.005 || p >= 0.995) {
        if (curtain && curtain.dataset.active !== "0") {
          curtain.dataset.active = "0";
        }
        root.style.setProperty("--oc-opacity", "0");
        root.style.setProperty("--oc-events", "none");
        root.style.setProperty("--oc-exit-y", "0%");
        root.style.setProperty(
          "--oc-clip",
          "polygon(44% 94%, 56% 94%, 58% 100%, 42% 100%)",
        );
        return;
      }

      if (curtain && curtain.dataset.active !== "1") {
        curtain.dataset.active = "1";
      }
      root.style.setProperty("--oc-opacity", "1");
      root.style.setProperty("--oc-events", p > 0.28 && p < 0.78 ? "auto" : "none");

      if (p <= 0.35) {
        const e = easeInOutCubic(p / 0.35);
        // Bottom-center trapezoid grows seamlessly upward & outward into 100% viewport
        const topLeftX = 43.5 * (1 - e);
        const topRightX = 56.5 + 43.5 * e;
        const botLeftX = 41.5 * (1 - e);
        const botRightX = 58.5 + 41.5 * e;
        const topY = 93.5 * (1 - e);
        root.style.setProperty(
          "--oc-clip",
          `polygon(${topLeftX.toFixed(2)}% ${topY.toFixed(2)}%, ${topRightX.toFixed(2)}% ${topY.toFixed(2)}%, ${botRightX.toFixed(2)}% 100%, ${botLeftX.toFixed(2)}% 100%)`,
        );
        root.style.setProperty("--oc-exit-y", "0%");
      } else if (p <= 0.72) {
        root.style.setProperty(
          "--oc-clip",
          "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
        );
        root.style.setProperty("--oc-exit-y", "0%");
      } else {
        const e = easeInOutCubic((p - 0.72) / 0.28);
        root.style.setProperty(
          "--oc-clip",
          "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
        );
        root.style.setProperty("--oc-exit-y", `${(-e * 100).toFixed(2)}%`);
      }

      root.style.setProperty("--oc-marquee-x", `${((p - 0.5) * -320).toFixed(1)}px`);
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
    <div className="hp-scroll-root" ref={rootRef}>
      {/* Section 1: Dead-front CRT workstation hero */}
      <VintageComputer
        onReplayIntro={() => setShowIntro(true)}
        controlledMode={uploadMode}
        onModeChange={setUploadMode}
        onBusyChange={setIsBusy}
        hideFooter
      />

      {/* Section 2: Exploded 4-layer isometric stack anatomy with giant background type */}
      <ExplodedAnatomy />

      {/* Section 3: Scroll track driving trapezoid → full-bleed orange Matrix rain wipe */}
      <div ref={orangeTrackRef}>
        <OrangeCurtain
          onTryDemo={() => void handleTryDemo()}
          onSelectMode={scrollToUploader}
          isBusy={isBusy}
        />
      </div>

      {/* Section 4: Clean 4-corner technical viewfinder finale (no duplicate computer) */}
      <ViewfinderFinale
        latestSessionId={latestSessionId}
        onTryDemo={() => void handleTryDemo()}
        onOpenLatest={(sid) =>
          navigate(`/repository?session=${encodeURIComponent(sid)}`)
        }
        onScrollTop={() => scrollToUploader()}
        isBusy={isBusy}
      />

      {/* Persistent fixed bottom HUD footer */}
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
            <span ref={hudPctRef}>000%</span>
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
