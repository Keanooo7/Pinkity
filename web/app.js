// In the Pink phone client: zip → zone → paint sun → plan → plant doctor.
// Talks to the same-origin server (CONTRACT.md: zone.lookup@1, garden.plan@1, plant.diagnose@1).

const $ = (id) => document.getElementById(id);
const SIZES = { windowsill: [4, 1], balcony: [6, 4], backyard: [8, 6] };
const SUN_LABEL = { full: "full sun", partial: "partial sun", shade: "shade" };

const state = {
  demo: new URLSearchParams(location.search).get("demo") === "1" || localStorage.getItem("itp-demo") === "1",
  zip: "94401",
  zone: null,
  kind: "balcony",
  brush: "full",
  cells: [], // sun per cell, row-major: "full" | "partial" | "shade" | "none"
  plan: null,
  photo: null, // { base64, mime }
};

// ---------- API ----------
async function api(path, body) {
  const url = path + (state.demo ? (path.includes("?") ? "&" : "?") + "demo=1" : "");
  const res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function withLoading(text, fn) {
  $("loadingText").textContent = text;
  $("loading").hidden = false;
  try {
    return await fn();
  } catch (e) {
    toast(e.message.length > 120 ? e.message.slice(0, 120) + "…" : e.message);
    throw e;
  } finally {
    $("loading").hidden = true;
  }
}

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 3500);
}

// A little rising chime when something lands (iOS Safari has no vibration API).
function chime() {
  try {
    const ctx = (chime.ctx ||= new (window.AudioContext || window.webkitAudioContext)());
    [659, 880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {}
  navigator.vibrate?.(30);
}

// ---------- 1. zip → zone ----------
$("findZone").onclick = async () => {
  const zip = $("zip").value.trim();
  if (!/^\d{5}$/.test(zip)) return toast("Enter a 5-digit zip code");
  state.zip = zip;
  const z = await withLoading("Finding your zone…", () => api(`/api/zone?zip=${zip}`));
  state.zone = z.zone;
  $("zoneBig").textContent = z.zone;
  $("zoneSub").textContent = `Coldest winter nights: ${z.temperature_range}°F`;
  $("zoneCard").hidden = false;
  chime();
};
$("zip").addEventListener("keydown", (e) => e.key === "Enter" && $("findZone").click());
$("toSpace").onclick = () => {
  show("s-space");
  if (!state.cells.length) setKind(state.kind);
};

// ---------- 2. space + sun painter ----------
function setKind(kind) {
  state.kind = kind;
  const [cols, rows] = SIZES[kind];
  state.cells = Array(cols * rows).fill("none");
  for (const c of document.querySelectorAll("#kinds .chip")) c.classList.toggle("on", c.dataset.kind === kind);
  renderPaintGrid();
}
for (const c of document.querySelectorAll("#kinds .chip")) c.onclick = () => setKind(c.dataset.kind);
for (const b of document.querySelectorAll("#brushes .brush"))
  b.onclick = () => {
    state.brush = b.dataset.sun;
    for (const o of document.querySelectorAll("#brushes .brush")) o.classList.toggle("on", o === b);
  };

function renderPaintGrid() {
  const [cols] = SIZES[state.kind];
  const g = $("paintGrid");
  g.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  g.innerHTML = state.cells.map((s, i) => `<div class="cell ${s}" data-i="${i}"></div>`).join("");
}

// Tap or drag to paint. Pointer events cover touch on iOS.
let painting = false;
function paintAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el?.classList.contains("cell") || !$("paintGrid").contains(el)) return;
  const i = Number(el.dataset.i);
  if (state.cells[i] === state.brush) return;
  state.cells[i] = state.brush;
  el.className = `cell ${state.brush}`;
}
$("paintGrid").addEventListener("pointerdown", (e) => {
  painting = true;
  $("paintGrid").setPointerCapture(e.pointerId);
  paintAt(e.clientX, e.clientY);
});
$("paintGrid").addEventListener("pointermove", (e) => painting && paintAt(e.clientX, e.clientY));
for (const ev of ["pointerup", "pointercancel"]) $("paintGrid").addEventListener(ev, () => (painting = false));

$("autoPaint").onclick = () => {
  const [cols] = SIZES[state.kind];
  state.cells = state.cells.map((_, i) => {
    const x = i % cols;
    return ["full", "partial", "shade"][Math.min(2, Math.floor((x / cols) * 3))];
  });
  renderPaintGrid();
};

$("makePlan").onclick = async () => {
  const [cols, rows] = SIZES[state.kind];
  if (!state.cells.some((s) => s !== "none")) return toast("Paint at least one square with sun first");
  const cells = state.cells.map((s, i) => ({ x: i % cols, y: Math.floor(i / cols), sun: s === "none" ? null : s }));
  const plan = await withLoading("Designing your garden…", () =>
    api("/api/plan", { zip: state.zip, space: { kind: state.kind, cols, rows, cells } }),
  );
  state.plan = { ...plan, cols, rows, sunCells: [...state.cells] };
  renderPlan();
  show("s-plan");
  chime();
};

// ---------- 3. plan ----------
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function renderPlan() {
  const p = state.plan;
  $("planZone").textContent = `Zone ${p.zone}`;
  const byCell = new Map(p.placements.map((pl) => [`${pl.x},${pl.y}`, pl]));
  const g = $("planGrid");
  g.style.gridTemplateColumns = `repeat(${p.cols}, 1fr)`;
  g.innerHTML = p.sunCells
    .map((s, i) => {
      const pl = byCell.get(`${i % p.cols},${Math.floor(i / p.cols)}`);
      return `<div class="cell ${s}" data-i="${i}" style="animation-delay:${i * 25}ms">${pl ? esc(pl.emoji) : ""}</div>`;
    })
    .join("");
  g.onclick = (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    const i = Number(cell.dataset.i);
    const pl = byCell.get(`${i % p.cols},${Math.floor(i / p.cols)}`);
    for (const c of g.children) c.classList.toggle("sel", c === cell && !!pl);
    $("cellWhy").innerHTML = pl
      ? `<b>${esc(pl.emoji)} ${esc(pl.plant)}</b> · ${SUN_LABEL[p.sunCells[i]]}<br>${esc(pl.why)}`
      : "No soil here.";
  };
  $("cellWhy").textContent = "Tap a plant to see why it's there.";
  $("pinkPick").innerHTML = `<b>🌸 Your pink pick: ${esc(p.pink_pick.plant)}</b>${esc(p.pink_pick.why)}`;
  $("companions").innerHTML = p.companions.length
    ? p.companions.map((c) => `<div class="card"><b>${esc(c.plants[0])} + ${esc(c.plants[1])}</b>${esc(c.why)}</div>`).join("")
    : `<div class="card">No pairings this time.</div>`;
  $("avoid").innerHTML = p.avoid.map((a) => `<div class="card avoid"><b>${esc(a.plant)}</b>${esc(a.why)}</div>`).join("");
  const names = [...new Set(p.placements.map((pl) => pl.plant))];
  $("plantList").innerHTML = names.map((n) => `<option value="${esc(n)}">`).join("");
}

$("toDoctor").onclick = () => show("s-doctor");
$("backToSpace").onclick = () => show("s-space");
$("backToPlan").onclick = () => (state.plan ? show("s-plan") : show("s-space"));

// ---------- 4. plant doctor ----------
function updateDiagnoseButton() {
  $("diagnose").disabled = !(state.photo && $("plantName").value.trim());
}
$("plantName").addEventListener("input", updateDiagnoseButton);

$("photo").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    state.photo = await resizeToJpeg(file, 1024);
    $("preview").src = `data:image/jpeg;base64,${state.photo.base64}`;
    $("preview").hidden = false;
    $("photoHint").hidden = true;
    $("result").hidden = true;
  } catch {
    toast("Couldn't read that photo. Try another one.");
  }
  updateDiagnoseButton();
});

// Downscale on the phone so uploads are small and fast (contract: ~1024 px, under 4 MB).
function resizeToJpeg(file, max) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ base64: c.toDataURL("image/jpeg", 0.85).split(",")[1], mime: "image/jpeg" });
    };
    img.onerror = reject;
    img.src = url;
  });
}

const STATUS_LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" };

$("diagnose").onclick = async () => {
  const d = await withLoading("Examining your plant…", () =>
    api("/api/diagnose", {
      plant_name: $("plantName").value.trim(),
      image_base64: state.photo.base64,
      image_mime: state.photo.mime,
      plan_id: state.plan?.plan_id,
    }),
  );
  $("result").innerHTML = `
    <span class="status ${esc(d.status)}">${STATUS_LABEL[d.status] ?? esc(d.status)}</span>
    <div><b>${esc(d.plant)}</b>${esc(d.summary)}</div>
    <h4>Likely causes</h4><ul>${d.causes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
    <h4>What to do</h4><ul>${d.fixes.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
    <div class="conf">Confidence ${Math.round(d.confidence * 100)}%</div>`;
  $("result").hidden = false;
  $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  chime();
};

// ---------- demo mode: tap the logo 5 times ----------
function renderDemo() {
  $("demoBadge").hidden = !state.demo;
}
let taps = 0;
$("logo").onclick = () => {
  if (++taps < 5) return setTimeout(() => (taps = 0), 1500);
  taps = 0;
  state.demo = !state.demo;
  localStorage.setItem("itp-demo", state.demo ? "1" : "0");
  renderDemo();
  toast(state.demo ? "Demo mode on: seeded data, no network" : "Live mode");
};
renderDemo();
