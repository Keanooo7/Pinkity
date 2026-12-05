// Pink Thumb phone client: photo + question + spot → plant.diagnose@2 (CONTRACT.md).

const $ = (id) => document.getElementById(id);
const HISTORY_KEY = "itp-history";
const state = {
  demo: new URLSearchParams(location.search).get("demo") === "1" || localStorage.getItem("itp-demo") === "1",
  photo: null, // { base64, mime, thumb }
  spotNotes: "", // from spot.scan@1, passed to the diagnosis
  heading: null, // compass direction the camera faces (0 = N), from the sensor or the picker
  pitch: null,
  liveCompass: false,
  manualHeading: false,
  kind: localStorage.getItem("itp-kind") || "balcony",
  sun: localStorage.getItem("itp-sun") || "partial",
  screen: "s-ask",
};
$("zip").value = localStorage.getItem("itp-zip") || "94401";

// ---------- helpers ----------
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function show(id) {
  state.screen = id;
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  $("diagnose").hidden = id !== "s-ask";
  $("again").hidden = id === "s-ask";
  $("again").textContent = id === "s-history" ? "📷 New checkup" : "📷 Check another plant";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 4000);
}

// A little rising chime when the diagnosis lands (iOS Safari has no vibration API).
function chime() {
  try {
    const ctx = (chime.ctx ||= new (window.AudioContext || window.webkitAudioContext)());
    [659, 880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {}
}

// A shower of pink petals over the result.
function petals() {
  const box = $("petals");
  box.innerHTML = "";
  for (let i = 0; i < 26; i++) {
    const p = document.createElement("i");
    p.textContent = ["🌸", "🩷", "🌷"][i % 3];
    p.style.left = `${Math.random() * 100}%`;
    p.style.animationDelay = `${Math.random() * 0.6}s`;
    p.style.animationDuration = `${1.8 + Math.random() * 1.4}s`;
    p.style.fontSize = `${14 + Math.random() * 16}px`;
    box.appendChild(p);
  }
  setTimeout(() => (box.innerHTML = ""), 3800);
}

// ---------- segmented choices ----------
function seg(id, key) {
  const btns = document.querySelectorAll(`#${id} button`);
  const paint = () => btns.forEach((b) => b.classList.toggle("on", b.dataset.v === state[key]));
  btns.forEach((b) => (b.onclick = () => {
    state[key] = b.dataset.v;
    localStorage.setItem(`itp-${key}`, state[key]);
    paint();
  }));
  paint();
}
seg("kinds", "kind");
seg("suns", "sun");

for (const c of document.querySelectorAll("#suggest .chip"))
  c.onclick = () => {
    $("question").value = c.textContent;
    for (const o of document.querySelectorAll("#suggest .chip")) o.classList.toggle("on", o === c);
  };
$("question").addEventListener("input", () => document.querySelectorAll("#suggest .chip").forEach((o) => o.classList.remove("on")));

function updateButton() {
  $("diagnose").disabled = !state.photo;
  $("diagnose").textContent = !state.photo ? "📷 Add a photo first" : "🩺 Diagnose";
}
$("plantName").addEventListener("input", updateButton);
for (const id of ["plantName", "question", "zip"])
  $(id).addEventListener("keydown", (e) => e.key === "Enter" && e.target.blur());

// ---------- photo ----------
async function onPhoto(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    state.photo = await resizeToJpeg(file, 1024);
    $("preview").src = `data:image/jpeg;base64,${state.photo.base64}`;
    $("preview").hidden = false;
    $("photoEmpty").hidden = true;
    $("photoCard").classList.add("has");
    $("camLabel").textContent = "Retake";
  } catch {
    toast("Couldn't read that photo. Try another one.");
  }
  updateButton();
}
$("photoCam").addEventListener("change", onPhoto);
$("photoLib").addEventListener("change", onPhoto);

// Redraw on a canvas: shrinks the upload (contract: ~1024 px) and bakes in the photo's rotation.
function resizeToJpeg(file, max) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const draw = (limit, q) => {
        const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", q).split(",")[1];
      };
      const out = { base64: draw(max, 0.85), mime: "image/jpeg", thumb: draw(160, 0.7) };
      URL.revokeObjectURL(url);
      resolve(out);
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ---------- compass: which way the light comes from ----------
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compassName = (h) => COMPASS[Math.round((((h % 360) + 360) % 360) / 45) % 8];
function paintCompass() {
  const name = state.heading == null ? null : compassName(state.heading);
  document.querySelectorAll("#compass .chip").forEach((c) => c.classList.toggle("on", c.textContent === name));
  $("facingLive").textContent = state.heading == null ? "" : `${name} ${Math.round(state.heading)}°${state.liveCompass ? " · live" : ""}`;
}
for (const c of document.querySelectorAll("#compass .chip"))
  c.onclick = () => {
    state.manualHeading = true;
    state.liveCompass = false;
    state.heading = Number(c.dataset.h);
    state.pitch = null;
    paintCompass();
  };

// iPhone gives the compass only after a tap and only on HTTPS (the installed app); elsewhere the picker is the fallback.
let compassOn = false;
function startCompass() {
  if (compassOn || typeof DeviceOrientationEvent === "undefined") return;
  compassOn = true;
  const listen = () => {
    const on = (e) => {
      const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null);
      if (h == null || Number.isNaN(h)) return;
      if (state.manualHeading) return; // a manual pick wins over the sensor
      state.liveCompass = true;
      state.heading = h;
      state.pitch = e.beta != null ? Math.round(e.beta - 90) : null; // upright phone = 0, tilted back = up
      paintCompass();
    };
    window.addEventListener("deviceorientationabsolute", on);
    window.addEventListener("deviceorientation", on);
  };
  const req = DeviceOrientationEvent.requestPermission;
  if (typeof req === "function") req.call(DeviceOrientationEvent).then((p) => p === "granted" && listen()).catch(() => {});
  else listen();
}
$("spotScan").addEventListener("pointerdown", startCompass, { once: false });

// ---------- spot scan (spot.scan@1) ----------
$("spotPhoto").addEventListener("change", async (e) => {
  // Freeze the direction from when the camera opened, before the phone moved.
  const heading = state.heading, pitch = state.pitch;
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  const box = $("spotResult");
  let img;
  try {
    img = await resizeToJpeg(file, 1024);
  } catch {
    return toast("Couldn't read that photo. Try another one.");
  }
  box.hidden = false;
  box.className = "spot-result loading";
  box.innerHTML = `<img src="data:image/jpeg;base64,${img.thumb}" alt=""><div><b>Reading the light…</b><small>Looking at windows, shadows and what's nearby</small></div>`;
  try {
    const res = await fetch("/api/spot" + (state.demo ? "?demo=1" : ""), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        image_base64: img.base64,
        image_mime: img.mime,
        heading: heading ?? undefined,
        pitch: pitch ?? undefined,
        zip: /^\d{5}$/.test($("zip").value.trim()) ? $("zip").value.trim() : undefined,
      }),
    });
    const d = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
    state.kind = d.kind;
    state.sun = d.sun;
    state.spotNotes = d.notes || d.light_summary || "";
    for (const id of ["kinds", "suns"]) document.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle("on", b.dataset.v === state[id === "kinds" ? "kind" : "sun"]));
    box.className = "spot-result";
    box.innerHTML = `<img src="data:image/jpeg;base64,${img.thumb}" alt="">
      <div><b>☀️ ${esc(d.light_summary)}</b>
      ${d.direct_sun_hours != null ? `<div class="sunline">≈ ${d.direct_sun_hours} h direct sun today${d.facing ? ` · facing ${esc(d.facing.compass)}` : ""}${d.sun_path?.window ? ` · ${esc(d.sun_path.window)}` : ""}</div>` : ""}
      ${d.hazards.length ? `<div class="hazards">${d.hazards.map((h) => `<span>⚠️ ${esc(h)}</span>`).join("")}</div>` : `<small>No hazards spotted.</small>`}
      <small class="auto">Spot and sun set below · ${Math.round(d.confidence * 100)}% sure</small></div>`;
    chime();
  } catch (err) {
    box.hidden = true;
    toast(`Couldn't scan the spot: ${err.message.slice(0, 80)}`);
  }
});

// ---------- diagnose ----------
const SCAN_MSGS = ["Looking at the leaves…", "Checking colour and spots…", "Reading today's weather…", "Thinking about its spot…", "Writing your plan for today…"];

$("diagnose").onclick = async () => {
  if ($("diagnose").disabled) return;
  const zip = $("zip").value.trim();
  if (zip && !/^\d{5}$/.test(zip)) return toast("Zip code should be 5 digits");
  localStorage.setItem("itp-zip", zip);
  const ask = {
    plant_name: $("plantName").value.trim() || undefined,
    question: $("question").value.trim() || undefined,
    zip: zip || undefined,
    spot: { kind: state.kind, sun: state.sun, notes: state.spotNotes || undefined },
  };

  $("scanImg").src = `data:image/jpeg;base64,${state.photo.base64}`;
  $("scan").hidden = false;
  let m = 0;
  $("scanMsg").textContent = SCAN_MSGS[0];
  const ticker = setInterval(() => ($("scanMsg").textContent = SCAN_MSGS[++m % SCAN_MSGS.length]), 1300);
  try {
    const res = await fetch("/api/diagnose" + (state.demo ? "?demo=1" : ""), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...ask, image_base64: state.photo.base64, image_mime: state.photo.mime }),
    });
    const d = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
    const entry = { at: Date.now(), ask, thumb: state.photo.thumb, result: d };
    saveHistory(entry);
    renderResult(entry, state.photo.base64);
    show("s-result");
    chime();
    petals();
  } catch (e) {
    toast(`Couldn't diagnose: ${e.message.slice(0, 90)}. Tap Diagnose to retry.`);
  } finally {
    clearInterval(ticker);
    $("scan").hidden = true;
  }
};

const STATUS_LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" };
const KIND_ICON = { windowsill: "🪟", balcony: "🏙️", backyard: "🏡", indoor: "🛋️" };
const SUN_LABEL = { full: "full sun", partial: "partial sun", shade: "shade" };

function renderResult(entry, fullPhoto) {
  const d = entry.result;
  state.current = entry;
  $("hero").className = `hero ${d.status}`;
  $("resultPhoto").src = `data:image/jpeg;base64,${fullPhoto || entry.thumb}`;
  $("status").className = `status ${d.status}`;
  $("status").textContent = STATUS_LABEL[d.status] ?? d.status;
  $("resultPlant").textContent = cap(d.plant);
  const pct = Math.round((d.confidence ?? 0.5) * 100);
  $("ringVal").style.strokeDasharray = `${pct} 100`;
  $("ringPct").innerHTML = `${pct}%<small>sure</small>`;
  $("summary").textContent = d.summary;
  resetPreview(fullPhoto || entry.thumb);
  resetRepot(d.plant);

  renderHealth(entry);

  // marks (diagnose@4): circle where the doctor sees the trouble, on the uncropped photo.
  const marks = Array.isArray(d.marks) ? d.marks : [];
  $("marked").hidden = !marks.length;
  $("markedImg").src = $("resultPhoto").src;
  $("markPins").innerHTML = marks
    .map(
      (m, i) => `<div class="pin ${m.x > 0.6 ? "left" : ""} ${marks.slice(0, i).some((o) => Math.hypot(o.x - m.x, o.y - m.y) < 0.2) ? "nolabel" : ""}" style="left:${(m.x * 100).toFixed(1)}%;top:${(m.y * 100).toFixed(1)}%;animation-delay:${0.4 + i * 0.35}s">
        <span class="ring-pulse"></span><span class="pin-label">${esc(cap(m.label || "Here"))}</span></div>`,
    )
    .join("");

  const ctx = [];
  if (d.context?.zone) ctx.push(`📍 Zone ${d.context.zone}`);
  if (d.context?.weather) ctx.push(`🌤️ ${d.context.weather.replace(/^Today /, "")}`);
  ctx.push(`${KIND_ICON[entry.ask.spot.kind] ?? ""} ${cap(entry.ask.spot.kind)} · ${SUN_LABEL[entry.ask.spot.sun]}`);
  $("ctx").innerHTML = ctx.map((c) => `<span class="ctx-chip">${esc(c)}</span>`).join("");

  const checks = d.checks?.length ? d.checks : (d.causes || []).map((c) => ({ cause: c, confidence: "medium", how_to_check: "" }));
  $("checks").innerHTML = checks
    .map(
      (c, i) => `<details class="card cause" ${i === 0 ? "open" : ""}>
        <summary><span class="rank">${i + 1}</span><b>${esc(cap(c.cause))}</b><span class="lvl ${esc(c.confidence)}">${esc(c.confidence)}</span></summary>
        ${c.how_to_check ? `<div class="how"><span>🔍 How to check</span>${esc(c.how_to_check)}</div>` : ""}
      </details>`,
    )
    .join("");
  const todo = d.do_today?.length ? d.do_today : d.fixes || [];
  $("doToday").innerHTML = todo.map((t) => `<label class="todo"><input type="checkbox"><span>${esc(t)}</span></label>`).join("");
  // collapsible rows: subtitles + start closed on every new result
  const top = checks[0];
  $("whySub").textContent = top ? `Most likely: ${cap(top.cause)}${checks.length > 1 ? ` + ${checks.length - 1} more` : ""}` : "";
  for (const el of document.querySelectorAll("#s-result details.more")) el.open = false;

  // recovery plan (diagnose@5)
  const plan = Array.isArray(d.plan) ? d.plan : [];
  $("planWrap").hidden = !plan.length;
  $("recheck").textContent = plan.length ? `${plan.length} steps${d.recheck_in_days ? ` · re-check in ${d.recheck_in_days} days` : ""}` : "";
  $("plan").innerHTML = plan
    .map((p) => `<li class="${p.day === 1 ? "today" : ""}"><span class="day">${p.day === 1 ? "Today" : `Day ${p.day}`}</span><span class="step">${esc(p.step)}</span></li>`)
    .join("");
  $("expert").hidden = !d.see_expert_if;
  $("expert").innerHTML = `<b>🧑‍🌾 See an expert if</b>${esc(d.see_expert_if)}`;
}

// ---------- share ----------
$("share").onclick = async () => {
  const e = state.current;
  if (!e) return;
  const d = e.result;
  const text =
    `${cap(d.plant)}: ${STATUS_LABEL[d.status] ?? d.status} · health ${scoreOf(d)}/100\n${d.summary}\n\nDo today:\n` +
    (d.do_today || d.fixes || []).map((t) => `• ${t}`).join("\n") +
    `\n\nChecked with Pink Thumb 🌸`;
  const btn = $("share");
  btn.disabled = true;
  try {
    // An image card first (Snapchat, Instagram, Messages take it as a photo); plain text where files can't be shared.
    let file = null;
    try {
      const blob = await shareCard(e);
      file = new File([blob], `pink-thumb-${String(d.plant || "plant").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`, { type: "image/png" });
    } catch {}
    if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `My ${d.plant} checkup`, text: `My ${d.plant} is ${scoreOf(d)}/100 on Pink Thumb 🌸` });
    else if (navigator.share) await navigator.share({ title: `My ${d.plant} checkup`, text });
    else if (file) {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      toast("Saved your Pink Thumb card");
    } else {
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard");
    }
  } catch {
  } finally {
    btn.disabled = false;
  }
};

/** A 1080x1350 story card: photo, plant, status, health score, change and this plant's progress line. */
async function shareCard(entry) {
  const d = entry.result;
  const W = 1080, H = 1350;
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = c.getContext("2d");
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#ffe1f3"); bg.addColorStop(0.55, "#ffbaff"); bg.addColorStop(1, "#ff6aa9");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const font = (w, px) => `${w} ${px}px -apple-system, "SF Pro Rounded", system-ui, sans-serif`;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

  // photo
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = $("resultPhoto").src; });
  const px = 70, py = 150, pw = W - 140, ph = 640;
  g.save(); rr(px, py, pw, ph, 48); g.clip();
  const s = Math.max(pw / img.width, ph / img.height);
  g.drawImage(img, px + (pw - img.width * s) / 2, py + (ph - img.height * s) / 2, img.width * s, img.height * s);
  g.restore();
  g.lineWidth = 10; g.strokeStyle = "#fff"; rr(px, py, pw, ph, 48); g.stroke();

  // header
  g.fillStyle = "#5c1a3b"; g.font = font(800, 54); g.fillText("🌸 Pink Thumb", 70, 100);
  g.font = font(600, 34); g.textAlign = "right"; g.fillStyle = "#9b3d6a";
  g.fillText(new Date(entry.at || Date.now()).toLocaleDateString(undefined, { month: "short", day: "numeric" }), W - 70, 100);
  g.textAlign = "left";

  // panel
  const y0 = 830;
  g.fillStyle = "rgba(255,255,255,.82)"; rr(70, y0, W - 140, 440, 44); g.fill();
  const score = scoreOf(d);
  g.fillStyle = score >= 70 ? "#2fa36b" : score >= 40 ? "#e08a1e" : "#d93a4a";
  g.font = font(900, 150); g.fillText(String(score), 110, y0 + 165);
  const sw = g.measureText(String(score)).width;
  g.fillStyle = "#a0647f"; g.font = font(700, 44); g.fillText("/100", 120 + sw, y0 + 165);
  g.fillStyle = "#5c1a3b"; g.font = font(800, 60);
  g.fillText(cap(String(d.plant || "My plant")).slice(0, 18), 500, y0 + 95);
  g.font = font(700, 38); g.fillStyle = "#c2185b";
  g.fillText((STATUS_LABEL[d.status] ?? "").slice(0, 24), 500, y0 + 150);

  // progress line for this plant
  const key = String(d.plant || "").trim().toLowerCase();
  let series = loadHistory().filter((x) => String(x.result?.plant || "").trim().toLowerCase() === key).slice(0, 8).reverse();
  if (!series.some((x) => x.at === entry.at)) series = [...series, entry].slice(-8);
  const prev = series.length > 1 ? scoreOf(series[series.length - 2].result) : null;
  g.font = font(700, 38); g.fillStyle = "#5c1a3b";
  g.fillText(prev === null ? "First checkup 🌱" : score > prev ? `▲ up ${score - prev} since last checkup` : score < prev ? `▼ down ${prev - score} since last checkup` : "Holding steady", 110, y0 + 240);
  if (series.length > 1) {
    const cx = 110, cw = W - 220, cy = y0 + 280, ch = 120;
    const pts = series.map((x, i) => [cx + (i * cw) / (series.length - 1), cy + ch - (scoreOf(x.result) / 100) * ch]);
    g.strokeStyle = "#ff3d8f"; g.lineWidth = 8; g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    pts.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, i === pts.length - 1 ? 14 : 9, 0, Math.PI * 2); g.fillStyle = i === pts.length - 1 ? "#ff3d8f" : "#fff"; g.fill(); g.lineWidth = 5; g.strokeStyle = "#ff3d8f"; g.stroke(); });
  } else {
    g.font = font(600, 32); g.fillStyle = "#a0647f";
    const line = String(d.summary || "").slice(0, 60);
    g.fillText(line + (String(d.summary || "").length > 60 ? "…" : ""), 110, y0 + 320);
  }
  g.font = font(700, 30); g.fillStyle = "#ffffff"; g.textAlign = "center";
  g.fillText("Checked with Pink Thumb · your plant doctor", W / 2, H - 30);
  return await new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("no image"))), "image/png"));
}

// ---------- history (return visits) ----------
const loadHistory = () => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
};
function saveHistory(entry) {
  const list = [entry, ...loadHistory()].slice(0, 12);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 4)));
  }
  renderHistoryButton();
}
function renderHistoryButton() {
  const n = loadHistory().length;
  $("historyBtn").hidden = n === 0;
  $("historyCount").textContent = n;
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString();
}
$("historyBtn").onclick = () => {
  const list = loadHistory();
  $("historyList").innerHTML = list
    .map(
      (e, i) => `<button class="card hist" data-i="${i}">
        <img src="data:image/jpeg;base64,${e.thumb}" alt="">
        <span><b>${esc(cap(e.result.plant))}</b><span class="status mini ${esc(e.result.status)}">${STATUS_LABEL[e.result.status] ?? ""}</span><small>${ago(e.at)}</small></span>
      </button>`,
    )
    .join("");
  for (const b of document.querySelectorAll(".hist"))
    b.onclick = () => {
      renderResult(list[Number(b.dataset.i)]);
      show("s-result");
    };
  show("s-history");
};
$("clearHistory").onclick = () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistoryButton();
  show("s-ask");
};

// ---------- navigation ----------
$("again").onclick = () => {
  state.photo = null;
  $("preview").hidden = true;
  $("photoEmpty").hidden = false;
  $("photoCard").classList.remove("has");
  $("camLabel").textContent = "Take photo";
  $("plantName").value = "";
  $("question").value = "";
  state.spotNotes = "";
  $("spotResult").hidden = true;
  document.querySelectorAll("#suggest .chip").forEach((o) => o.classList.remove("on"));
  updateButton();
  show("s-ask");
};
$("edit").onclick = () => show("s-ask");

// ---------- repotting guides (care.sources@1, Context.dev) ----------
function resetRepot(plant) {
  const name = cap(plant || "plant").toLowerCase();
  $("repotBtn").textContent = `🪴 How to repot your ${name}`;
  $("repotBtn").hidden = false;
  $("repotBtn").disabled = false;
  $("repotList").hidden = true;
  $("repotList").innerHTML = "";
}
function openLink(url) {
  // Inside the iOS app, navigating to an outside site opens Safari; in a browser, a new tab.
  if (window.Capacitor?.isNativePlatform?.()) location.href = url;
  else window.open(url, "_blank", "noopener");
}
$("repotBtn").onclick = async () => {
  const plant = state.current?.result?.plant || "";
  const btn = $("repotBtn");
  btn.disabled = true;
  btn.textContent = "🔎 Finding expert repotting guides…";
  try {
    const r = await fetch(`/api/sources?plant=${encodeURIComponent(plant)}&q=${encodeURIComponent("how to repot")}` + (state.demo ? "&demo=1" : ""));
    const j = r.ok ? await r.json() : { sources: [] };
    const list = (j.sources || []).filter((x) => /^https?:\/\//.test(x.url)).slice(0, 3);
    if (!list.length) throw new Error("no guides found");
    $("repotList").innerHTML =
      `<div class="xh">🪴 Repotting, from the experts</div>` +
      list
        .map((x) => {
          let host = "";
          try { host = new URL(x.url).hostname.replace(/^www\./, ""); } catch {}
          return `<a href="${esc(x.url)}" data-url="${esc(x.url)}"><b>${esc(x.title || host)}</b><small>${esc(host)}${x.snippet ? " · " + esc(x.snippet.slice(0, 110)) : ""}</small></a>`;
        })
        .join("") +
      `<small class="repot-note">Found with Context.dev · university extension guides</small>`;
    for (const a of $("repotList").querySelectorAll("a")) a.onclick = (ev) => (ev.preventDefault(), openLink(a.dataset.url));
    $("repotList").hidden = false;
    btn.hidden = true;
  } catch {
    btn.disabled = false;
    btn.textContent = "🪴 Try the repotting guides again";
  }
};

// ---------- plant.preview@1: "Back in the pink" (Runware) ----------
let previewSrc = "";
function resetPreview(base64) {
  previewSrc = base64 || "";
  $("previewPair").hidden = true;
  $("previewAfter").removeAttribute("src");
  $("previewBtn").hidden = false;
  $("previewBtn").disabled = false;
  $("previewBtn").textContent = "✨ See it back in the pink";
  $("previewNote").textContent = "Imagined from your photo with Runware";
}
$("previewBtn").onclick = async () => {
  const d = state.current?.result;
  if (!previewSrc) return;
  const btn = $("previewBtn");
  btn.disabled = true;
  btn.textContent = "🌱 Growing it back…";
  try {
    const img = $("resultPhoto");
    const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.75;
    const res = await fetch("/api/preview" + (state.demo ? "?demo=1" : ""), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image_base64: previewSrc, image_mime: "image/jpeg", plant: d?.plant, aspect }),
    });
    const p = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (!res.ok || !p.image_url) throw new Error(p.error || `HTTP ${res.status}`);
    await new Promise((ok, bad) => {
      const after = $("previewAfter");
      after.onload = ok;
      after.onerror = () => bad(new Error("image didn't load"));
      after.src = p.image_url;
    });
    $("previewBefore").src = `data:image/jpeg;base64,${previewSrc}`;
    $("previewPair").hidden = false;
    btn.hidden = true;
    $("previewNote").textContent = "Imagined with Runware: what it can look like once you follow today's steps";
    chime();
    petals();
    $("previewCard").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (e) {
    btn.disabled = false;
    btn.textContent = "✨ Try the preview again";
    toast(`Preview unavailable: ${String(e.message).slice(0, 80)}`);
  }
};

// ---------- demo mode: tap the logo 5 times; a single tap goes home ----------
function renderDemo() {
  $("demoBadge").hidden = !state.demo;
}
let taps = 0;
$("logo").onclick = () => {
  if (state.screen !== "s-ask" && taps === 0) show("s-ask");
  if (++taps < 5) return void setTimeout(() => (taps = 0), 1500);
  taps = 0;
  state.demo = !state.demo;
  localStorage.setItem("itp-demo", state.demo ? "1" : "0");
  renderDemo();
  toast(state.demo ? "Demo mode on: seeded answer, no network" : "Live mode");
};

renderDemo();
renderHistoryButton();
updateButton();
show("s-ask");

// ---------- manual-entry dropdown: a one-line summary of what's set, so it can stay closed ----------
const KIND_NAME = { windowsill: "Window", balcony: "Balcony", backyard: "Yard", indoor: "Indoors" };
const SUN_NAME = { full: "Full sun", partial: "Partial sun", shade: "Shade" };
function renderManualSummary() {
  const bits = [];
  const plant = $("plantName").value.trim();
  if (plant) bits.push(cap(plant));
  bits.push(KIND_NAME[state.kind] || state.kind, SUN_NAME[state.sun] || state.sun);
  const zip = $("zip").value.trim();
  if (zip) bits.push(zip);
  if ($("question").value.trim()) bits.push("❓");
  $("manualSummary").textContent = bits.filter(Boolean).join(" · ");
}
for (const id of ["details"]) {
  $(id).addEventListener("input", () => setTimeout(renderManualSummary));
  $(id).addEventListener("click", () => setTimeout(renderManualSummary));
}
// The spot scan and My plants' re-check fill these fields from outside the dropdown.
new MutationObserver(renderManualSummary).observe($("details"), { subtree: true, attributes: true, attributeFilter: ["class"] });
for (const id of ["plantName", "zip", "question"]) $(id).addEventListener("change", renderManualSummary);
setInterval(renderManualSummary, 1500);
renderManualSummary();

// Brendan's extras box (talk + sources) attaches after #expert; lift it next to the preview so the voice stays one tap away.
document.addEventListener("DOMContentLoaded", () => {
  const box = document.querySelector("#s-result .xtra");
  if (box) $("previewCard").after(box);
});
// Fold Brendan's "What the experts say" list to its header; tap to open (delegated, so re-renders keep working).
document.addEventListener("click", (e) => {
  const h = e.target.closest?.("#s-result .xtra .xsrc .xh");
  if (h) h.parentElement.classList.toggle("open");
});

// ---------- health score over time (diagnose@6) ----------
const STATUS_SCORE = { in_the_pink: 85, needs_care: 55, critical: 25 };
const scoreOf = (r) => (Number.isFinite(r?.health_score) ? r.health_score : STATUS_SCORE[r?.status] ?? 55);
const axisLabel = (t) =>
  new Date(t).toDateString() === new Date().toDateString()
    ? new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M/i, (_, x) => x.toLowerCase())
    : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
function renderHealth(entry) {
  const d = entry.result;
  const score = scoreOf(d);
  const key = String(d.plant || "").trim().toLowerCase();
  // This plant's checkups, oldest first (history is newest first and already includes this one).
  let series = loadHistory()
    .filter((e) => String(e.result?.plant || "").trim().toLowerCase() === key)
    .slice(0, 8)
    .reverse();
  if (!series.some((e) => e.at === entry.at)) series = [...series, entry].slice(-8);
  $("health").hidden = false;
  $("healthNum").textContent = score;
  $("health").style.setProperty("--hc", score >= 70 ? "#2fa36b" : score >= 40 ? "#e08a1e" : "#d93a4a");
  const prev = series.length > 1 ? scoreOf(series[series.length - 2].result) : null;
  $("healthTrend").textContent =
    prev === null ? "First checkup: re-check to track progress"
    : score > prev ? `▲ up ${score - prev} since ${ago(series[series.length - 2].at)}`
    : score < prev ? `▼ down ${prev - score} since ${ago(series[series.length - 2].at)}`
    : `= same as ${ago(series[series.length - 2].at)}`;
  const svg = $("healthChart");
  svg.toggleAttribute("hidden", series.length < 2);
  $("healthAxis").innerHTML = "";
  if (series.length < 2) return;
  const W = 300, H = 90, pad = 8;
  const pts = series.map((e, i) => [pad + (i * (W - 2 * pad)) / (series.length - 1), H - pad - (scoreOf(e.result) / 100) * (H - 2 * pad)]);
  const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  svg.innerHTML =
    `<defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3d8f" stop-opacity=".35"/><stop offset="1" stop-color="#ff3d8f" stop-opacity="0"/></linearGradient></defs>` +
    [70, 40].map((v) => `<line x1="0" x2="${W}" y1="${H - pad - (v / 100) * (H - 2 * pad)}" y2="${H - pad - (v / 100) * (H - 2 * pad)}" class="hgrid"/>`).join("") +
    `<polygon points="${pts[0][0]},${H} ${line} ${pts[pts.length - 1][0]},${H}" fill="url(#hg)"/>` +
    `<polyline points="${line}" class="hline"/>` +
    pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 5 : 3.5}" class="hdot${i === pts.length - 1 ? " now" : ""}"/>`).join("");
  $("healthAxis").innerHTML = series
    .map((e, i) => `<span>${i === series.length - 1 ? "now" : esc(axisLabel(e.at))}<b>${scoreOf(e.result)}</b></span>`)
    .join("");
}
