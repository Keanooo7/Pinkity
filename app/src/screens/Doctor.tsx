import { useRef, useState } from "react";
import { diagnose, type Diagnosis, type SpotKind, type Sun } from "../lib/api";
import { toJpegBase64 } from "../lib/image";
import { addHistory, buzz, loadPrefs, savePrefs } from "../lib/store";
import { Dock, Loading, TopBar } from "../ui/kit";

const QUESTIONS = ["Why are the leaves curling?", "Why are the leaves yellow?", "Is this overwatered?", "What are these spots?"];
const SPOTS: { kind: SpotKind; label: string }[] = [
  { kind: "windowsill", label: "🪟 Windowsill" },
  { kind: "balcony", label: "🏙️ Balcony" },
  { kind: "backyard", label: "🏡 Backyard" },
  { kind: "indoor", label: "🛋️ Indoors" },
];
const SUNS: { sun: Sun; label: string }[] = [
  { sun: "full", label: "☀️ Full sun" },
  { sun: "partial", label: "⛅ Partial" },
  { sun: "shade", label: "🌥️ Shade" },
];

// Camera or photo → resize to 1024 px JPEG → POST /api/diagnose (plant.diagnose@2) with the question, zip and spot.
export default function Doctor(props: { plantName?: string; onBack: () => void; onResult: (d: Diagnosis, plantName: string) => void }) {
  const prefs = loadPrefs();
  const [name, setName] = useState(props.plantName ?? "");
  const [question, setQuestion] = useState("");
  const [zip, setZip] = useState(prefs.zip ?? "");
  const [kind, setKind] = useState<SpotKind | null>(prefs.spot?.kind ?? null);
  const [sun, setSun] = useState<Sun | null>(prefs.spot?.sun ?? null);
  const [photo, setPhoto] = useState<{ base64: string; dataUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr("");
    try {
      setPhoto(await toJpegBase64(f));
    } catch {
      setErr("Couldn't read that photo. Try another one.");
    }
  };

  const run = async () => {
    if (!photo) return;
    setBusy(true);
    setErr("");
    const spot = kind && sun ? { kind, sun } : undefined;
    const okZip = /^\d{5}$/.test(zip) ? zip : undefined;
    savePrefs({ zip: okZip, spot });
    try {
      const d = await diagnose({
        plant_name: name.trim() || "Unknown plant",
        image_base64: photo.base64,
        image_mime: "image/jpeg",
        question: question.trim() || undefined,
        zip: okZip,
        spot,
      });
      addHistory({ diagnosis: d, plantName: name, at: Date.now() });
      buzz(80);
      props.onResult(d, name);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <TopBar title="Plant doctor" onBack={props.onBack} />

      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <button
        className="card"
        onClick={() => input.current?.click()}
        style={{ minHeight: 220, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, overflow: "hidden", cursor: "pointer", font: "inherit", color: "inherit" }}
      >
        {photo ? (
          <img src={photo.dataUrl} alt="Your plant" style={{ width: "100%", maxHeight: 340, objectFit: "cover" }} />
        ) : (
          <span style={{ textAlign: "center" }}>
            <span style={{ fontSize: 56, display: "block" }}>📸</span>
            <b>Take or choose a photo</b>
            <span className="muted small" style={{ display: "block" }}>Get close to the leaves, undersides too</span>
          </span>
        )}
      </button>
      {photo && !busy && (
        <button className="chip" style={{ alignSelf: "center" }} onClick={() => input.current?.click()}>
          Retake photo
        </button>
      )}

      <input className="field" placeholder="What plant is it? e.g. Pepper" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" placeholder="What's worrying you? (optional)" value={question} onChange={(e) => setQuestion(e.target.value)} />
      <div className="row">
        {QUESTIONS.map((q) => (
          <button key={q} className={`chip ${question === q ? "on" : ""}`} onClick={() => setQuestion(question === q ? "" : q)}>
            {q}
          </button>
        ))}
      </div>

      <div className="card">
        <h2>Where does it live?</h2>
        <p className="muted small" style={{ marginTop: 4 }}>Sun and weather change the answer. Both optional.</p>
        <div className="row" style={{ marginTop: 10 }}>
          {SPOTS.map((s) => (
            <button key={s.kind} className={`chip ${kind === s.kind ? "on" : ""}`} onClick={() => setKind(kind === s.kind ? null : s.kind)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          {SUNS.map((s) => (
            <button key={s.sun} className={`chip ${sun === s.sun ? "on" : ""}`} onClick={() => setSun(sun === s.sun ? null : s.sun)}>
              {s.label}
            </button>
          ))}
        </div>
        <input
          className="field"
          style={{ marginTop: 10, fontSize: 17 }}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Zip code, for today's weather"
          value={zip}
          onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
        />
      </div>

      {busy && <Loading text="The doctor is looking closely…" />}
      {err && (
        <div className="error">
          {err}{" "}
          <button className="btn" style={{ marginTop: 8 }} onClick={run}>Try again</button>
        </div>
      )}

      <Dock>
        <button className="btn primary" disabled={!photo || busy} onClick={run}>
          {busy ? "Checking…" : photo ? "Diagnose" : "Add a photo first"}
        </button>
      </Dock>
    </div>
  );
}
