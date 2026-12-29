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

function canScrollWithin(target: EventTarget | null, deltaY: number): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) {
        return true;
      }
      if (deltaY < 0 && node.scrollTop > 0) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function HomePage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const orangeTrackRef = useRef<HTMLDivElement>(null);
  const hudPctRef = useRef<HTMLSpanElement>(null);
  const ctaBtnRef = useRef<HTMLButtonElement>(null);
  const scrollToYRef = useRef<((y: number) => void) | null>(null);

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
   * Pure GPU-composited scroll choreography — ZERO React re-renders, ZERO
   * dynamic clip-path, ZERO root CSS variable churn, ZERO layout reads on scroll!
   *   1) Solid orange trapezoid (static clip-path) scales up via transform from
   *      the exact LOAD CODEBASE button size to swallow the full viewport.
   *   2) Matrix rain & CLI transcript fade in cleanly over the solid orange.
   *   3) Both layers slide straight upward revealing the Viewfinder Finale.
   *   4) The bottom LOAD CODEBASE button disappears once the wipe starts and
   *      stays hidden after scrolling past the orange section.
   */
  useEffect(() => {
    const root = rootRef.current;
    const track = orangeTrackRef.current;
    const wipe = document.getElementById("murphy-orange-wipe");
    const content = document.getElementById("murphy-orange-content");
    const marquee = document.getElementById("murphy-orange-marquee");
    const cta = ctaBtnRef.current;
    if (!root || !track || !wipe || !content) return;

    const pctEls = Array.from(root.querySelectorAll<HTMLElement>("[data-scroll-pct]"));

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let rafId = 0;
    let lastPct = -1;
    let maxScroll = 1;
    let vh = window.innerHeight;
    let vw = window.innerWidth;
    let trackTopDoc = 0;
    let totalSpan = 1;
    let sx0 = 0.16;
    let sy0 = 0.05;
    let rainActive = false;
    let ctaHidden = false;
    let contentEventsOn = false;
    let orangeVisible = false;

    const measure = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const rect = track.getBoundingClientRect();
      trackTopDoc = rect.top + window.scrollY;
      totalSpan = Math.max(1, rect.height + vh * 0.12);
      if (cta) {
        sx0 = Math.max(0.08, cta.offsetWidth / Math.max(1, vw));
        sy0 = Math.max(0.025, cta.offsetHeight / Math.max(1, vh));
      }
    };

    const setRain = (on: boolean) => {
      if (rainActive === on) return;
      rainActive = on;
      content.dataset.active = on ? "1" : "0";
    };

    const setContentEvents = (on: boolean) => {
      if (contentEventsOn === on) return;
      contentEventsOn = on;
      content.style.pointerEvents = on ? "auto" : "none";
    };

    const setOrangeVisible = (on: boolean) => {
      if (orangeVisible === on) return;
      orangeVisible = on;
      const v = on ? "visible" : "hidden";
      wipe.style.visibility = v;
      content.style.visibility = v;
    };

    const setCtaVisibility = (hidden: boolean, opacity: number) => {
      if (cta && ctaHidden !== hidden) {
        ctaHidden = hidden;
        cta.style.pointerEvents = hidden ? "none" : "auto";
        cta.tabIndex = hidden ? -1 : 0;
        cta.setAttribute("aria-hidden", hidden ? "true" : "false");
      }
      if (cta) {
        cta.style.opacity = opacity.toFixed(3);
        cta.style.transform = hidden
          ? "translate3d(0, 120%, 0)"
          : "translate3d(0, 0, 0)";
      }
    };

    const update = (sy = window.scrollY) => {
      rafId = 0;

      const pct = Math.max(0, Math.min(100, Math.round((sy / maxScroll) * 100)));
      if (pct !== lastPct) {
        lastPct = pct;
        const padded = `${String(pct).padStart(3, "0")}%`;
        if (hudPctRef.current) hudPctRef.current.textContent = padded;
        for (const el of pctEls) el.textContent = padded;
      }

      // Track normalized progress across the orange scroll section:
      //   0.00 -> track top hits viewport bottom
      //   0.30 -> trapezoid finishes expanding into full-screen orange
      //   0.72 -> begins sliding cleanly up off the screen
      //   1.00 -> fully exited above viewport
      const p = (sy + vh - trackTopDoc) / totalSpan;

      if (p <= 0.002) {
        // Above the orange section: button visible, orange layers dormant (no overdraw!)
        setOrangeVisible(false);
        wipe.style.opacity = "0";
        wipe.style.transform = `translate3d(0, 0, 0) scale(${sx0.toFixed(4)}, ${sy0.toFixed(4)})`;
        content.style.opacity = "0";
        content.style.transform = "translate3d(0, 0, 0)";
        setContentEvents(false);
        setRain(false);
        setCtaVisibility(false, 1);
        return;
      }

      if (p >= 0.998) {
        // Scrolled past the orange section: hide layers & button completely
        setOrangeVisible(false);
        wipe.style.opacity = "0";
        content.style.opacity = "0";
        setContentEvents(false);
        setRain(false);
        setCtaVisibility(true, 0);
        return;
      }

      setOrangeVisible(true);

      // Fade out & hide LOAD CODEBASE button immediately as it turns into the orange wipe
      if (p < 0.06) {
        const fade = 1 - p / 0.06;
        setCtaVisibility(false, Math.max(0, fade));
      } else {
        setCtaVisibility(true, 0);
      }

      // Rain starts just before content fades in so glyphs are already moving
      setRain(p >= 0.24 && p < 0.98);
      setContentEvents(p >= 0.34 && p <= 0.78);

      if (p <= 0.30) {
        // Phase 1: trapezoid scales up smoothly from exact button box to full viewport
        const e = easeInOutCubic(Math.min(1, p / 0.30));
        const sx = sx0 + (1.3 - sx0) * e;
        const syScale = sy0 + (1.02 - sy0) * e;
        wipe.style.opacity = "1";
        wipe.style.transform = `translate3d(0, 0, 0) scale(${sx.toFixed(4)}, ${syScale.toFixed(4)})`;
        content.style.opacity = "0";
        content.style.transform = "translate3d(0, 0, 0)";
      } else if (p <= 0.42) {
        // Phase 1b: fade in Matrix rain, marquee & CLI terminal cleanly on full orange
        wipe.style.opacity = "1";
        wipe.style.transform = "translate3d(0, 0, 0) scale(1.3, 1.02)";
        const contentAlpha = easeInOutCubic(Math.min(1, (p - 0.30) / 0.12));
        content.style.opacity = contentAlpha.toFixed(3);
        content.style.transform = "translate3d(0, 0, 0)";
      } else if (p <= 0.72) {
        // Phase 2: hold full-bleed orange with Matrix rain & CLI transcript
        wipe.style.opacity = "1";
        wipe.style.transform = "translate3d(0, 0, 0) scale(1.3, 1.02)";
        content.style.opacity = "1";
        content.style.transform = "translate3d(0, 0, 0)";
      } else {
        // Phase 3: slide cleanly straight up revealing Section 4 Viewfinder Finale
        const e = easeInOutCubic(Math.min(1, (p - 0.72) / 0.28));
        const exitPct = (-e * 100).toFixed(2);
        wipe.style.opacity = "1";
        wipe.style.transform = `translate3d(0, ${exitPct}%, 0) scale(1.3, 1.02)`;
        content.style.opacity = "1";
        content.style.transform = `translate3d(0, ${exitPct}%, 0)`;
      }

      if (marquee) {
        marquee.style.transform = `translate3d(${((p - 0.5) * -320).toFixed(1)}px, 0, 0)`;
      }
    };

    // Unified frame-rate-independent smooth wheel scrolling (desktop only;
    // mobile touch momentum stays 100% native 120Hz hardware-accelerated).
    let targetY = window.scrollY;
    let currentY = window.scrollY;
    let lastWrittenY = window.scrollY;
    let prevWrittenY = window.scrollY;
    let smoothRaf = 0;
    let lastTime = 0;
    const clampScroll = (y: number) => Math.max(0, Math.min(maxScroll, y));

    const writeScroll = (y: number) => {
      prevWrittenY = lastWrittenY;
      lastWrittenY = Math.round(y);
      window.scrollTo({ top: lastWrittenY, behavior: "instant" });
    };

    const stopSmooth = () => {
      if (smoothRaf) {
        window.cancelAnimationFrame(smoothRaf);
        smoothRaf = 0;
        lastTime = 0;
      }
      currentY = window.scrollY;
      targetY = window.scrollY;
      lastWrittenY = window.scrollY;
      prevWrittenY = window.scrollY;
    };

    const smoothTick = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      const diff = targetY - currentY;

      if (Math.abs(diff) < 0.5) {
        currentY = targetY;
        writeScroll(currentY);
        update(lastWrittenY);
        smoothRaf = 0;
        lastTime = 0;
        return;
      }

      // Exponential smoothing independent of 60Hz / 120Hz / 144Hz refresh rate
      const factor = 1 - Math.exp(-10.5 * dt);
      currentY += diff * factor;
      writeScroll(currentY);
      update(lastWrittenY);
      smoothRaf = window.requestAnimationFrame(smoothTick);
    };

    const startSmoothTo = (nextTarget: number) => {
      targetY = clampScroll(nextTarget);
      if (prefersReduced) {
        currentY = targetY;
        writeScroll(currentY);
        update(lastWrittenY);
        return;
      }
      if (!smoothRaf) {
        lastTime = 0;
        smoothRaf = window.requestAnimationFrame(smoothTick);
      }
    };

    scrollToYRef.current = startSmoothTo;

    const onWheel = (event: WheelEvent) => {
      if (prefersReduced || event.ctrlKey || event.metaKey || event.altKey) return;
      if (canScrollWithin(event.target, event.deltaY)) return;

      event.preventDefault();
      const mult =
        event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? vh : 1;
      const delta = event.deltaY * mult;
      startSmoothTo(targetY + delta);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const navKeys = [
        "ArrowUp",
        "ArrowDown",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        " ",
      ];
      if (navKeys.includes(event.key)) {
        stopSmooth();
      }
    };

    const onScroll = () => {
      const sy = window.scrollY;
      // Ignore async scroll events emitted by our own smoothTick writeScroll()
      if (
        smoothRaf &&
        (Math.abs(sy - lastWrittenY) <= 4 || Math.abs(sy - prevWrittenY) <= 4)
      ) {
        return;
      }
      // User moved scroll via scrollbar drag, keyboard nav, or native mobile touch
      if (smoothRaf) {
        stopSmooth();
      } else {
        currentY = sy;
        targetY = sy;
        lastWrittenY = sy;
        prevWrittenY = sy;
      }
      if (!rafId) rafId = window.requestAnimationFrame(() => update(window.scrollY));
    };

    const onResize = () => {
      measure();
      stopSmooth();
      update(window.scrollY);
    };

    const ro = new ResizeObserver(onResize);
    ro.observe(root);

    measure();
    update(window.scrollY);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      scrollToYRef.current = null;
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (smoothRaf) window.cancelAnimationFrame(smoothRaf);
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
    if (scrollToYRef.current) {
      scrollToYRef.current(0);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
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
          ref={ctaBtnRef}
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
