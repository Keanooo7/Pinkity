// In the Pink phone client: photo + question + spot → plant.diagnose@2 (CONTRACT.md).

const $ = (id) => document.getElementById(id);
const HISTORY_KEY = "itp-history";
const state = {
  demo: new URLSearchParams(location.search).get("demo") === "1" || localStorage.getItem("itp-demo") === "1",
  photo: null, // { base64, mime, thumb }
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
  const ready = !!(state.photo && $("plantName").value.trim());
  $("diagnose").disabled = !ready;
  $("diagnose").textContent = !state.photo ? "📷 Add a photo first" : !$("plantName").value.trim() ? "✏️ Name the plant" : "🩺 Diagnose";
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
  if (!$("plantName").value) setTimeout(() => $("plantName").focus(), 150);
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

// ---------- diagnose ----------
const SCAN_MSGS = ["Looking at the leaves…", "Checking colour and spots…", "Reading today's weather…", "Thinking about its spot…", "Writing your plan for today…"];

$("diagnose").onclick = async () => {
  if ($("diagnose").disabled) return;
  const zip = $("zip").value.trim();
  if (zip && !/^\d{5}$/.test(zip)) return toast("Zip code should be 5 digits");
  localStorage.setItem("itp-zip", zip);
  const ask = {
    plant_name: $("plantName").value.trim(),
    question: $("question").value.trim() || undefined,
    zip: zip || undefined,
    spot: { kind: state.kind, sun: state.sun },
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
  $("expert").hidden = !d.see_expert_if;
  $("expert").innerHTML = `<b>🧑‍🌾 See an expert if</b>${esc(d.see_expert_if)}`;
}

// ---------- share ----------
$("share").onclick = async () => {
  const e = state.current;
  if (!e) return;
  const d = e.result;
  const text =
    `${cap(d.plant)}: ${STATUS_LABEL[d.status] ?? d.status}\n${d.summary}\n\nDo today:\n` +
    (d.do_today || d.fixes || []).map((t) => `• ${t}`).join("\n") +
    `\n\nChecked with In the Pink 🌸`;
  try {
    if (navigator.share) await navigator.share({ title: `My ${d.plant} checkup`, text });
    else {
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard");
    }
  } catch {}
};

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
  document.querySelectorAll("#suggest .chip").forEach((o) => o.classList.remove("on"));
  updateButton();
  show("s-ask");
};
$("edit").onclick = () => show("s-ask");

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
