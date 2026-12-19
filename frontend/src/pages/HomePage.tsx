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
      <VintageComputer onReplayIntro={() => setShowIntro(true)} />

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
    </>
  );
}

export default HomePage;
