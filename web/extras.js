// Sponsor extras on the result screen (CONTRACT.md voice.speak@1, care.sources@1):
//   🔊 Hear from your plant  → POST /api/speak   (OpenAI text-to-speech, the plant talks in first person)
//   📚 Sources               → GET  /api/sources (Context.dev search of care guides)
// ("See it back in the pink", plant.preview@1, lives in app.js.)
// Loaded after app.js and progress.js; wraps renderResult. Each piece hides itself if its route fails, so this is safe
// to ship before the server routes exist.
(function () {
  if (typeof renderResult !== "function") return;

  const style = document.createElement("style");
  style.textContent = `
    .xtra { display: flex; flex-direction: column; gap: 10px; margin: 12px 0; }
    .xtra button.xbtn { min-height: 52px; border-radius: 999px; border: 1.5px solid var(--pink-400, #ff6aa9); background: #fff;
      color: var(--pink-700, #c2185b); font: inherit; font-weight: 800; font-size: 16px; cursor: pointer; }
    .xtra button.xbtn.playing { background: var(--pink-500, #ff3d8f); color: #fff; border-color: var(--pink-500, #ff3d8f); }
    .xtra button.xbtn:disabled { opacity: .6; }
    .xsrc { background: #fff; border: 1.5px solid var(--pink-200, #ffc2dd); border-radius: 18px; padding: 12px 14px; }
    .xsrc .xh { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--pink-700, #c2185b); }
    .xsrc a { display: block; margin-top: 10px; text-decoration: none; color: var(--pink-900, #5c1a3b); }
    .xsrc a b { display: block; font-size: 14px; }
    .xsrc a small { display: block; color: #a0647f; font-size: 12px; margin-top: 2px; }`;
  document.head.appendChild(style);

  const box = document.createElement("div");
  box.className = "xtra";
  const anchor = document.getElementById("expert");
  if (anchor) anchor.after(box);

  const demoQ = () => (typeof state !== "undefined" && state.demo ? "demo=1" : "");
  const withQ = (path) => (demoQ() ? path + (path.includes("?") ? "&" : "?") + demoQ() : path);
  const safe = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const say = (m) => (typeof toast === "function" ? toast(m) : null);
  const plantName = (d) => (d.plant ? d.plant[0].toUpperCase() + d.plant.slice(1) : "plant");
  // A silent clip, played on the tap itself, unlocks audio so the real clip can play after the network call.
  const SILENT = "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRBqpAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==";
  const audio = new Audio();
  let token = 0;

  function speechFor(d) {
    const today = (d.do_today && d.do_today.length ? d.do_today : d.fixes || []).slice(0, 3);
    const text = `Hi, I'm your ${d.plant || "plant"}. ${d.summary || ""} ${today.length ? "Today, please: " + today.join(". ") + "." : ""}`;
    return text.replace(/\s+/g, " ").trim().slice(0, 600);
  }

  function render(entry) {
    const my = ++token;
    const d = entry.result || {};
    audio.pause();
    box.innerHTML = `
      <button class="xbtn" id="xSpeak">🔊 Hear from your ${safe(plantName(d).toLowerCase())}</button>
      <div class="xsrc" id="xSrc" hidden></div>`;

    // 🔊 the plant talks (OpenAI)
    const speak = box.querySelector("#xSpeak");
    speak.onclick = async () => {
      if (speak.classList.contains("playing")) {
        audio.pause();
        speak.classList.remove("playing");
        speak.textContent = `🔊 Hear from your ${plantName(d).toLowerCase()}`;
        return;
      }
      audio.src = SILENT;
      audio.play().catch(() => {});
      speak.disabled = true;
      speak.textContent = "🌱 Clearing its throat…";
      try {
        const r = await fetch(withQ("/api/speak"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ plant: d.plant, status: d.status, text: speechFor(d) }),
        });
        if (my !== token) return;
        if (r.status === 204 || !r.ok) throw new Error(r.status === 204 ? "voice isn't switched on yet" : `HTTP ${r.status}`);
        audio.src = URL.createObjectURL(await r.blob());
        await audio.play();
        speak.classList.add("playing");
        speak.textContent = "⏸ Your plant is talking…";
        audio.onended = () => {
          speak.classList.remove("playing");
          speak.textContent = `🔊 Hear it again`;
        };
      } catch (e) {
        if (my !== token) return;
        speak.hidden = true;
        say(`Your plant is shy right now (${String(e.message).slice(0, 60)})`);
      } finally {
        speak.disabled = false;
      }
    };

    // 📚 sources (Context.dev)
    const q = (entry.ask && entry.ask.question) || (d.checks && d.checks[0] && d.checks[0].cause) || (d.causes && d.causes[0]) || "care problems";
    fetch(withQ(`/api/sources?plant=${encodeURIComponent(d.plant || "")}&q=${encodeURIComponent(q)}`))
      .then((r) => (r.ok ? r.json() : { sources: [] }))
      .then((j) => {
        if (my !== token) return;
        const list = (j && Array.isArray(j.sources) ? j.sources : []).filter((s) => s && /^https?:\/\//.test(s.url)).slice(0, 3);
        const el = box.querySelector("#xSrc");
        if (!list.length) return;
        el.innerHTML =
          `<div class="xh">📚 What the experts say</div>` +
          list
            .map((s) => {
              let host = "";
              try { host = new URL(s.url).hostname.replace(/^www\./, ""); } catch {}
              return `<a href="${safe(s.url)}" data-url="${safe(s.url)}"><b>${safe(s.title || host)}</b><small>${safe(host)}${s.snippet ? " · " + safe(String(s.snippet).slice(0, 120)) : ""}</small></a>`;
            })
            .join("");
        for (const a of el.querySelectorAll("a"))
          a.onclick = (ev) => {
            ev.preventDefault();
            // Inside the iOS app, navigating to an outside site opens it in Safari; in a browser, use a new tab.
            if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) location.href = a.dataset.url;
            else window.open(a.dataset.url, "_blank", "noopener");
          };
        el.hidden = false;
      })
      .catch(() => {});
  }

  const base = renderResult;
  window.renderResult = function (entry, fullPhoto) {
    base(entry, fullPhoto);
    try {
      render(entry);
    } catch (e) {
      box.innerHTML = "";
    }
  };
})();
