// Step-by-step repotting guide (CONTRACT.md plant.repot@1), drawn like a LEGO instruction booklet: the pot to use, the
// soil mix as a bar, what you need, then swipeable numbered steps, each with a Runware illustration.
// Rendered inside app.js's #repot card: the same "How to repot" tap that lists Context.dev guides (app.js) also
// fetches /api/repot and shows the booklet above that list. app.js is untouched.
(function () {
  const card = document.getElementById("repot");
  const btn = document.getElementById("repotBtn");
  const listEl = document.getElementById("repotList");
  if (!card || !btn) return;

  const style = document.createElement("style");
  style.textContent = `
    .rp { margin: 10px 0 4px; }
    .rp-when { font-size: 14px; color: var(--pink-900, #5c1a3b); background: #fff7fb; border-radius: 14px; padding: 10px 12px; }
    .rp-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
    .rp-box { background: #fff; border: 1.5px solid var(--pink-200, #ffc2dd); border-radius: 16px; padding: 10px 12px; font-size: 13px; }
    .rp-box b { display: block; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: var(--pink-700, #c2185b); margin-bottom: 4px; }
    .rp-bar { display: flex; height: 26px; border-radius: 999px; overflow: hidden; margin: 6px 0; }
    .rp-bar span { display: flex; align-items: center; justify-content: center; color: #fff; font-size: 11px; font-weight: 800; }
    .rp-legend { font-size: 12px; line-height: 1.5; color: var(--pink-900, #5c1a3b); }
    .rp-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
    .rp-steps { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 12px 2px 8px; -webkit-overflow-scrolling: touch; }
    .rp-step { flex: 0 0 82%; scroll-snap-align: center; background: #fff; border: 2px solid var(--pink-900, #5c1a3b); border-radius: 18px;
      overflow: hidden; box-shadow: 4px 4px 0 var(--pink-300, #ff98c4); }
    .rp-art { position: relative; aspect-ratio: 1; background: #fff; display: flex; align-items: center; justify-content: center; font-size: 96px; }
    .rp-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .rp-n { position: absolute; top: 10px; left: 10px; width: 44px; height: 44px; border-radius: 50%; background: var(--pink-500, #ff3d8f);
      color: #fff; font-weight: 900; font-size: 22px; display: flex; align-items: center; justify-content: center; border: 3px solid #fff;
      box-shadow: 0 2px 6px rgba(92, 26, 59, .3); }
    .rp-txt { padding: 10px 12px 12px; border-top: 2px solid var(--pink-900, #5c1a3b); }
    .rp-txt b { display: block; font-size: 16px; color: var(--pink-900, #5c1a3b); }
    .rp-txt p { margin: 4px 0 0; font-size: 14px; line-height: 1.35; }
    .rp-hint { text-align: center; font-size: 12px; color: #a0647f; }
    .rp-after { margin-top: 8px; font-size: 13px; }
    .rp-after b { color: var(--pink-700, #c2185b); }
    .rp-loading { text-align: center; padding: 18px 8px; color: var(--pink-700, #c2185b); font-weight: 700; }
    .rp-loading div { font-size: 40px; animation: rpPulse 1s ease-in-out infinite; }
    @keyframes rpPulse { 50% { transform: scale(1.15) rotate(-6deg); } }`;
  document.head.appendChild(style);

  const box = document.createElement("div");
  box.className = "rp";
  box.hidden = true;
  if (listEl) listEl.before(box);
  else card.appendChild(box);

  const safe = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SHADES = ["#b533b5", "#8a2a8d", "#5e2363", "#3d1742"];
  // Step art when there's no Runware picture: pick by what the step is about.
  const ART = [
    [/mix|soil|substrat|stir/i, "🥣"], [/pot|layer|bottom/i, "🪴"], [/remove|slide|tip|out/i, "🫳"], [/root/i, "✂️"],
    [/depth|place|position|set/i, "📏"], [/fill|firm|press/i, "🤲"], [/water/i, "🚿"],
  ];
  const art = (s) => (ART.find(([re]) => re.test(`${s.title} ${s.text}`)) || [0, "🌱"])[1];
  let token = 0;
  let shownFor = null;

  async function load() {
    const entry = typeof state !== "undefined" ? state.current : null;
    const d = (entry && entry.result) || {};
    const key = `${d.plant}|${entry && entry.at}`;
    if (shownFor === key && !box.hidden) return;
    shownFor = key;
    const my = ++token;
    box.hidden = false;
    box.innerHTML = `<div class="rp-loading"><div>🪴</div>Drawing your step-by-step repotting guide…</div>`;
    try {
      const r = await fetch("/api/repot" + (typeof state !== "undefined" && state.demo ? "?demo=1" : ""), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plant: d.plant, status: d.status, summary: d.summary, spot: entry && entry.ask && entry.ask.spot }),
      });
      const g = await r.json().catch(() => ({}));
      if (my !== token) return;
      if (!r.ok || !Array.isArray(g.steps) || !g.steps.length) throw new Error(g.error || `HTTP ${r.status}`);
      render(g);
    } catch (e) {
      if (my !== token) return;
      box.hidden = true;
      shownFor = null;
    }
  }

  function render(g) {
    const mix = (g.mix || []).filter((m) => m.percent > 0);
    box.innerHTML = `
      ${g.when_to_repot ? `<div class="rp-when">🗓️ ${safe(g.when_to_repot)}</div>` : ""}
      <div class="rp-row">
        <div class="rp-box"><b>The pot</b>${safe(g.pot && g.pot.size)}${g.pot && g.pot.type ? `<br>${safe(g.pot.type)}` : ""}${g.pot && g.pot.drainage ? `<br><span style="color:var(--muted, #74467a)">${safe(g.pot.drainage)}</span>` : ""}</div>
        <div class="rp-box"><b>You'll need</b>${(g.tools || []).map(safe).join("<br>")}</div>
      </div>
      ${mix.length ? `<div class="rp-box" style="margin-top:10px"><b>The soil mix</b>
        <div class="rp-bar">${mix.map((m, i) => `<span style="width:${m.percent}%;background:${SHADES[i % 4]}">${m.percent}%</span>`).join("")}</div>
        <div class="rp-legend">${mix.map((m, i) => `<div><i style="background:${SHADES[i % 4]}"></i><b style="display:inline;font-size:12px;letter-spacing:0;text-transform:none;color:inherit">${safe(m.part)}</b>${m.why ? ` · ${safe(m.why)}` : ""}</div>`).join("")}</div></div>` : ""}
      <div class="rp-steps">${g.steps
        .map(
          (s, i) => `<div class="rp-step"><div class="rp-art">${s.image_url ? `<img src="${safe(s.image_url)}" alt="${safe(s.title)}" loading="lazy">` : art(s)}<span class="rp-n">${i + 1}</span></div>
          <div class="rp-txt"><b>${safe(s.title)}</b><p>${safe(s.text)}</p></div></div>`,
        )
        .join("")}</div>
      <div class="rp-hint">Swipe for each step · ${g.steps.length} steps</div>
      ${(g.aftercare || []).length ? `<div class="rp-after"><b>After:</b> ${g.aftercare.map(safe).join(" · ")}</div>` : ""}
      ${(g.avoid || []).length ? `<div class="rp-after"><b>Avoid:</b> ${g.avoid.map(safe).join(" · ")}</div>` : ""}`;
  }

  // Same tap as app.js's handler (which lists the Context.dev guides below).
  btn.addEventListener("click", load);

  // A new result resets the booklet.
  if (typeof renderResult === "function") {
    const base = renderResult;
    window.renderResult = function (entry, fullPhoto) {
      base(entry, fullPhoto);
      token++;
      shownFor = null;
      box.hidden = true;
      box.innerHTML = "";
    };
  }
})();
