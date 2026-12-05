// Re-check progress: when you check a plant you've checked before, the result shows how it has changed since last
// time ("Needs care → In the pink"), with both photos. Uses the checkups app.js already saves (itp-history); no server
// change. Loaded after app.js and wraps its renderResult, so app.js itself is untouched.
(function () {
  if (typeof renderResult !== "function" || typeof loadHistory !== "function") return;

  const RANK = { critical: 0, needs_care: 1, in_the_pink: 2 };
  const LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" };

  const style = document.createElement("style");
  style.textContent = `
    .progress { display: none; margin: 4px 0 12px; padding: 14px 16px; border-radius: 18px; background: #fff;
      border: 1.5px solid var(--pink-200, #ffc2dd); box-shadow: 0 6px 18px rgba(194, 24, 91, .08); }
    .progress.on { display: block; animation: progIn .45s cubic-bezier(.2, 1.4, .4, 1); }
    .progress.better { background: linear-gradient(135deg, #fff3f8, #ffe1ee); border-color: var(--pink-400, #ff6aa9); }
    .progress.worse { border-color: var(--pink-700, #c2185b); }
    .progress .ph { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--pink-700, #c2185b); }
    .progress .row2 { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
    .progress img { width: 56px; height: 56px; border-radius: 14px; object-fit: cover; flex: none; }
    .progress .arrow { font-size: 22px; color: var(--pink-500, #ff3d8f); flex: none; }
    .progress .st { font-size: 13px; font-weight: 700; color: var(--pink-900, #5c1a3b); line-height: 1.3; }
    .progress .st small { display: block; font-weight: 500; color: #a0647f; }
    .progress .verdict { margin-top: 10px; font-weight: 800; color: var(--pink-900, #5c1a3b); }
    @keyframes progIn { from { transform: scale(.9); opacity: 0; } to { transform: none; opacity: 1; } }`;
  document.head.appendChild(style);

  const box = document.createElement("div");
  box.className = "progress";
  box.id = "progress";
  const summary = document.getElementById("summary");
  if (summary) summary.after(box);

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const names = (e) => [norm(e.result && e.result.plant), norm(e.ask && e.ask.plant_name)].filter((n) => n && n !== "unknown plant");
  const samePlant = (a, b) => names(a).some((x) => names(b).some((y) => x === y || x.includes(y) || y.includes(x)));
  const when = (t) => (typeof ago === "function" ? ago(t) : new Date(t).toLocaleDateString());
  const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = (e) => Math.round(((e.result && e.result.confidence) || 0) * 100);

  function renderProgress(entry) {
    const prev = loadHistory().find((e) => e.at < entry.at && samePlant(e, entry));
    box.className = "progress";
    if (!prev) return;
    const before = RANK[prev.result.status] ?? 1;
    const now = RANK[entry.result.status] ?? 1;
    const verdict =
      now > before ? "It's getting better 🎉 Keep doing what you're doing."
      : now < before ? "It's getting worse. Start today's list now."
      : entry.result.status === "in_the_pink" ? "Still in the pink 🌸"
      : "About the same. Give the fixes a few more days.";
    box.className = `progress on ${now > before ? "better" : now < before ? "worse" : ""}`;
    box.innerHTML = `
      <div class="ph">Since your last checkup · ${safe(when(prev.at))}</div>
      <div class="row2">
        <img src="data:image/jpeg;base64,${prev.thumb}" alt="Last time">
        <span class="st">${LABEL[prev.result.status] ?? safe(prev.result.status)}<small>then</small></span>
        <span class="arrow">→</span>
        <img src="data:image/jpeg;base64,${entry.thumb}" alt="Now">
        <span class="st">${LABEL[entry.result.status] ?? safe(entry.result.status)}<small>now</small></span>
      </div>
      <div class="verdict">${safe(verdict)}</div>`;
  }

  const base = renderResult;
  window.renderResult = function (entry, fullPhoto) {
    base(entry, fullPhoto);
    try {
      renderProgress(entry);
    } catch (e) {
      box.className = "progress";
    }
  };
})();
