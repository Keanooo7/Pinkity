import { useRef, useState } from "react";
import { apiBase, isDemo, setApiBase, setDemo } from "../lib/api";
import { buzz, loadHistory } from "../lib/store";
import { Dock } from "../ui/kit";

const STATUS_LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" } as const;

export default function Home(props: { onDoctor: () => void }) {
  const history = loadHistory().slice(0, 5);
  const [demo, setDemoState] = useState(isDemo());
  const [panel, setPanel] = useState(false);
  const [server, setServer] = useState(apiBase());

  // Tap the logo 5 times quickly to open hidden settings: demo mode (every call gets ?demo=1, so it runs on seeded
  // data) and the server address (so a TestFlight build can be pointed at a new URL without a rebuild).
  const taps = useRef<number[]>([]);
  const onLogo = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 2000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      setPanel((v) => !v);
      buzz(60);
    }
  };

  return (
    <div className="screen">
      <div style={{ textAlign: "center", marginTop: 24 }} onClick={onLogo}>
        <div style={{ fontSize: 80 }}>🌸</div>
        <h1 style={{ margin: "4px 0 0", fontSize: 36, color: "var(--primary-deep)" }}>In the Pink</h1>
        <p className="muted">Snap a sad plant. Find out why, and what to do today.</p>
        {demo && <span className="chip on" style={{ marginTop: 8 }}>Demo mode</span>}
      </div>

      {panel && (
        <div className="card">
          <h2>Settings</h2>
          <label className="row" style={{ marginTop: 10 }}>
            <input
              type="checkbox"
              checked={demo}
              style={{ width: 22, height: 22, accentColor: "var(--primary)" }}
              onChange={(e) => {
                setDemo(e.target.checked);
                setDemoState(e.target.checked);
              }}
            />
            Demo mode (seeded answers, works offline)
          </label>
          <input
            className="field"
            style={{ fontSize: 15, marginTop: 10 }}
            placeholder="Server URL, e.g. https://….trycloudflare.com"
            value={server}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => setServer(e.target.value)}
            onBlur={() => setApiBase(server)}
          />
        </div>
      )}

      <button className="choice" onClick={props.onDoctor}>
        <span className="icon">📸</span>
        <span>
          <b>Check a plant</b>
          <span className="muted small">Yellow leaves, spots, droop, curling: one photo and we'll tell you</span>
        </span>
      </button>

      {history.length > 0 && (
        <div className="card">
          <h2>Recent checkups</h2>
          {history.map((h) => (
            <p key={h.at} className="small" style={{ marginTop: 10 }}>
              <b>{h.diagnosis.plant}</b> · {STATUS_LABEL[h.diagnosis.status] ?? h.diagnosis.status}
              <br />
              <span className="muted">{h.diagnosis.summary}</span>
            </p>
          ))}
        </div>
      )}

      <p className="tagline">In the Pink, because green is overrated.</p>
      <Dock>
        <button className="btn primary" onClick={props.onDoctor}>
          Check my plant
        </button>
      </Dock>
    </div>
  );
}
