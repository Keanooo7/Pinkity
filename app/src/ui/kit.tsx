import { useMemo, type ReactNode } from "react";

export function TopBar({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <div className="topbar">
      {onBack && (
        <button className="back" onClick={onBack} aria-label="Back">
          ‹
        </button>
      )}
      <h1>{title}</h1>
    </div>
  );
}

// The one primary button per screen, pinned at the bottom.
export function Dock({ children }: { children: ReactNode }) {
  return <div className="dock">{children}</div>;
}

export function Loading({ text }: { text: string }) {
  return (
    <div className="card" style={{ textAlign: "center", padding: 32 }}>
      <div className="leaf">🌸</div>
      <p className="muted">{text}</p>
    </div>
  );
}

export function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 1.6 + Math.random() * 1.4,
        color: ["#ff4fa0", "#ff8cc0", "#ffc2dc", "#e0367f", "#ffffff"][i % 5],
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} style={{ left: `${b.left}%`, background: b.color, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }} />
      ))}
    </div>
  );
}
