// In the Pink phone client: photo + question + spot → plant.diagnose@2 (CONTRACT.md).

const $ = (id) => document.getElementById(id);
const state = {
  demo: new URLSearchParams(location.search).get("demo") === "1" || localStorage.getItem("itp-demo") === "1",
  photo: null, // { base64, mime }
  kind: "balcony",
  sun: "partial",
};
$("zip").value = localStorage.getItem("itp-zip") || "94401";

// ---------- helpers ----------
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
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
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {}
  navigator.vibrate?.(30);
}

function chipGroup(id, key) {
  for (const c of document.querySelectorAll(`#${id} .chip`))
    c.onclick = () => {
      state[key] = c.dataset.v;
      for (const o of document.querySelectorAll(`#${id} .chip`)) o.classList.toggle("on", o === c);
    };
}
chipGroup("kinds", "kind");
chipGroup("suns", "sun");

for (const c of document.querySelectorAll("#suggest .chip"))
  c.onclick = () => {
    $("question").value = c.textContent;
    updateButton();
  };

function updateButton() {
  $("diagnose").disabled = !(state.photo && $("plantName").value.trim());
}
$("plantName").addEventListener("input", updateButton);

// ---------- photo ----------
$("photo").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    state.photo = await resizeToJpeg(file, 1024);
    $("preview").src = `data:image/jpeg;base64,${state.photo.base64}`;
    $("preview").hidden = false;
    $("photoHint").hidden = true;
  } catch {
    toast("Couldn't read that photo. Try another one.");
  }
  updateButton();
  if (!$("plantName").value) $("plantName").focus();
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

// ---------- diagnose ----------
$("diagnose").onclick = async () => {
  const zip = $("zip").value.trim();
  if (zip && !/^\d{5}$/.test(zip)) return toast("Zip code should be 5 digits");
  localStorage.setItem("itp-zip", zip);
  $("loading").hidden = false;
  try {
    const res = await fetch("/api/diagnose" + (state.demo ? "?demo=1" : ""), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        plant_name: $("plantName").value.trim(),
        image_base64: state.photo.base64,
        image_mime: state.photo.mime,
        question: $("question").value.trim() || undefined,
        zip: zip || undefined,
        spot: { kind: state.kind, sun: state.sun },
      }),
    });
    const d = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
    renderResult(d);
    show("s-result");
    chime();
  } catch (e) {
    toast(`Couldn't diagnose: ${e.message.slice(0, 100)}. Tap Diagnose to retry.`);
  } finally {
    $("loading").hidden = true;
  }
};

const STATUS_LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" };

function renderResult(d) {
  $("resultPhoto").src = `data:image/jpeg;base64,${state.photo.base64}`;
  $("status").className = `status ${d.status}`;
  $("status").textContent = STATUS_LABEL[d.status] ?? d.status;
  $("resultPlant").textContent = cap(d.plant);
  $("summary").textContent = d.summary;
  const ctx = [];
  if (d.context?.zone) ctx.push(`📍 Zone ${d.context.zone}`);
  if (d.context?.weather) ctx.push(`🌤️ ${d.context.weather}`);
  ctx.push(`${{ windowsill: "🪟", balcony: "🏙️", backyard: "🏡", indoor: "🛋️" }[state.kind]} ${state.kind}, ${state.sun} sun`);
  $("ctx").innerHTML = ctx.map((c) => `<span class="ctx-chip">${esc(c)}</span>`).join("");
  const checks = d.checks?.length ? d.checks : (d.causes || []).map((c) => ({ cause: c, confidence: "medium", how_to_check: "" }));
  $("checks").innerHTML = checks
    .map(
      (c, i) => `<div class="card cause">
        <div class="cause-top"><b>${i + 1}. ${esc(cap(c.cause))}</b><span class="lvl ${esc(c.confidence)}">${esc(c.confidence)}</span></div>
        ${c.how_to_check ? `<div class="how">🔍 ${esc(c.how_to_check)}</div>` : ""}
      </div>`,
    )
    .join("");
  const todo = d.do_today?.length ? d.do_today : d.fixes || [];
  $("doToday").innerHTML = todo.map((t) => `<label class="todo"><input type="checkbox"><span>${esc(t)}</span></label>`).join("");
  $("expert").hidden = !d.see_expert_if;
  $("expert").innerHTML = `<b>See an expert if</b>${esc(d.see_expert_if)}`;
  $("conf").textContent = `Overall confidence ${Math.round((d.confidence ?? 0.5) * 100)}%`;
}

$("again").onclick = () => {
  state.photo = null;
  $("photo").value = "";
  $("preview").hidden = true;
  $("photoHint").hidden = false;
  $("plantName").value = "";
  $("question").value = "";
  updateButton();
  show("s-ask");
};
$("edit").onclick = () => show("s-ask");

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
  toast(state.demo ? "Demo mode on: seeded answer, no network" : "Live mode");
};
renderDemo();
