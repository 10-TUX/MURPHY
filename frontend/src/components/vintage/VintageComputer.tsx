import RepositoryUpload from "../repository/RepositoryUpload";
import "./VintageComputer.css";

function VintageComputer() {
  return (
    <main className="vintage-desktop">
      <div className="computer">
        {/* CRT Monitor */}
        <section className="crt-monitor">
          <div className="monitor-bezel">
            <div className="crt-screen crt-powered-on">
              {/* Television static */}
              <div className="crt-noise" />

              {/* Scanline moving from bottom to top */}
              <div className="crt-scanline" />

              {/* Screen content */}
              <div className="crt-content">
                <div className="crt-brand">
                  M U R P H Y
                </div>

                <div className="crt-subtitle">
                  AI CODEBASE ASSISTANT
                </div>

                <div className="crt-divider" />

                <p className="crt-prompt">
                  YOUR CODEBASE AWAITS.
                </p>

                <RepositoryUpload />
              </div>

              {/* CRT glass reflections */}
              <div className="crt-glass" />
            </div>
          </div>

          {/* Monitor controls */}
          <div className="monitor-controls">
            <div className="monitor-vent" />

            <div className="monitor-status">
              <span className="power-led" />
              POWER
            </div>

            <div className="monitor-button">
              ⏻
            </div>
          </div>
        </section>

        {/* Computer tower */}
        <section className="computer-tower">
          <div className="tower-vents">
            {Array.from({ length: 12 }, (_, index) => (
              <span key={index} />
            ))}
          </div>

          <div className="tower-drive">
            <div className="drive-slot" />
            <div className="drive-led" />
          </div>

          <div className="tower-lower">
            <span>10-TUX</span>
            <span>MURPHY SYSTEM</span>
          </div>
        </section>

        {/* Keyboard */}
        <div className="retro-keyboard">
          {Array.from({ length: 4 }, (_, row) => (
            <div className="keyboard-row" key={row}>
              {Array.from(
                { length: row === 3 ? 12 : 15 },
                (_, key) => (
                  <span
                    className="keyboard-key"
                    key={key}
                  />
                ),
              )}
            </div>
          ))}
        </div>

        <div className="computer-shadow" />
      </div>
    </main>
  );
}

export default VintageComputer;