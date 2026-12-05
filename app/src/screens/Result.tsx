import type { Diagnosis } from "../lib/api";
import { Dock, TopBar } from "../ui/kit";

const STATUS = {
  in_the_pink: { label: "In the pink", emoji: "🌸", bg: "linear-gradient(135deg, #ff8cc0, #ff4fa0)" },
  needs_care: { label: "Needs care", emoji: "🩹", bg: "linear-gradient(135deg, #ffb07c, #ff4fa0)" },
  critical: { label: "Critical", emoji: "🚨", bg: "linear-gradient(135deg, #e0367f, #8e1150)" },
} as const;

// Confidence pills: high = solid pink, medium = pink outline, low = muted.
const PILL = {
  high: { background: "var(--primary)", color: "#fff", border: "1px solid var(--primary)" },
  medium: { background: "#fff", color: "var(--primary-deep)", border: "1px solid var(--primary)" },
  low: { background: "#fff", color: "var(--muted)", border: "1px solid var(--border)" },
} as const;

// plant.diagnose@2 result: status card, ranked checks, do today, see an expert if. Falls back to the @1 fields.
export default function Result(props: { diagnosis: Diagnosis; plantName: string; onBack: () => void; onAgain: () => void }) {
  const d = props.diagnosis;
  const s = STATUS[d.status] ?? STATUS.needs_care;
  const pct = Math.round((d.confidence ?? 0) * 100);
  const checks = d.checks?.length ? d.checks : null;
  const today = d.do_today?.length ? d.do_today : d.fixes;
  return (
    <div className="screen">
      <TopBar title={d.plant} onBack={props.onBack} />

      <div className="card" style={{ background: s.bg, color: "#fff", border: 0, textAlign: "center", padding: 24 }}>
        <div style={{ fontSize: 56, animation: "pop .5s cubic-bezier(.2,1.6,.4,1)" }}>{s.emoji}</div>
        <h2 style={{ color: "#fff", fontSize: 28, marginTop: 4 }}>{s.label}</h2>
        <p style={{ marginTop: 8 }}>{d.summary}</p>
        <div className="row" style={{ justifyContent: "center", marginTop: 12 }}>
          <span className="chip" style={{ background: "rgba(255,255,255,.25)", borderColor: "transparent", color: "#fff" }}>{pct}% confident</span>
          {d.context?.zone && (
            <span className="chip" style={{ background: "rgba(255,255,255,.25)", borderColor: "transparent", color: "#fff" }}>📍 Zone {d.context.zone}</span>
          )}
          {d.context?.weather && (
            <span className="chip" style={{ background: "rgba(255,255,255,.25)", borderColor: "transparent", color: "#fff" }}>🌤️ {d.context.weather}</span>
          )}
        </div>
      </div>

      {checks ? (
        <div className="card">
          <h2>Likely causes</h2>
          {checks.map((c, i) => (
            <div key={c.cause} style={{ marginTop: 12, paddingTop: i ? 12 : 0, borderTop: i ? "1px solid var(--border)" : 0 }}>
              <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                <b>
                  {i + 1}. {c.cause}
                </b>
                <span className="chip" style={{ ...PILL[c.confidence], minHeight: 28, flexShrink: 0 }}>{c.confidence}</span>
              </div>
              <p className="small" style={{ marginTop: 4 }}>
                <span className="muted">How to check: </span>
                {c.how_to_check}
              </p>
            </div>
          ))}
        </div>
      ) : (
        d.causes.length > 0 && (
          <div className="card">
            <h2>Likely causes</h2>
            <ol style={{ margin: "8px 0 0", paddingLeft: 20 }}>
              {d.causes.map((c) => (
                <li key={c} style={{ marginTop: 6 }}>{c}</li>
              ))}
            </ol>
          </div>
        )
      )}

      {today.length > 0 && (
        <div className="card">
          <h2>Do today</h2>
          {today.map((f) => (
            <label key={f} className="row" style={{ marginTop: 10, alignItems: "flex-start", flexWrap: "nowrap" }}>
              <input type="checkbox" style={{ width: 22, height: 22, accentColor: "var(--primary)", flexShrink: 0 }} />
              <span>{f}</span>
            </label>
          ))}
        </div>
      )}

      {d.see_expert_if && (
        <div className="card" style={{ background: "#fff7fb" }}>
          <h2>See an expert if</h2>
          <p className="small" style={{ marginTop: 6 }}>{d.see_expert_if}</p>
        </div>
      )}

      <Dock>
        <button className="btn primary" onClick={props.onAgain}>Check another photo</button>
      </Dock>
    </div>
  );
}
