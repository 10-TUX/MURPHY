import { useCallback, useState } from "react";
import { RotateCcw } from "lucide-react";
import MurphyIntro from "../components/intro/MurphyIntro";
import VintageComputer from "../components/vintage/VintageComputer";

const INTRO_STORAGE_KEY = "murphy_intro_seen";

function HomePage() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(INTRO_STORAGE_KEY) !== "1";
    } catch {
      return true;
    }
  });

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    setShowIntro(false);
  }, []);

  return (
    <>
      <VintageComputer />

      {showIntro && <MurphyIntro onComplete={handleIntroComplete} />}

      {!showIntro && (
        <button
          type="button"
          onClick={() => setShowIntro(true)}
          title="Replay MURPHY intro animation"
          style={{
            position: "fixed",
            right: "16px",
            bottom: "14px",
            zIndex: 50,
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 10px",
            fontFamily: '"Courier New", monospace',
            fontSize: "10px",
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: "#8da99a",
            background: "rgba(5, 17, 19, 0.72)",
            border: "1px solid rgba(142, 220, 176, 0.28)",
            borderRadius: "3px",
            cursor: "pointer",
          }}
        >
          <RotateCcw size={11} aria-hidden="true" />
          INTRO
        </button>
      )}
    </>
  );
}

export default HomePage;
