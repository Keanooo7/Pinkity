// My plants: a photo journal of every plant you've checked, kept on this phone (IndexedDB, no account, no cloud).
// Every diagnosis is filed under its plant with the full photo, so you can open a plant, scroll its checkups, and
// re-check it later (the next diagnosis compares against the last one, see progress.js).
// Inspired by Gardenize / GrowNotes (per-plant journal) and PlantReel (same-angle re-check photos).
// Loaded after app.js and wraps renderResult; app.js is untouched. Replaces the header's "Past checkups" button.
(function () {
  if (typeof renderResult !== "function" || !window.indexedDB) return;

  // ---------- storage ----------
  const DB = "itp-garden";
  let dbp = null;
  function db() {
    if (!dbp)
      dbp = new Promise((ok, bad) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore("plants", { keyPath: "id" });
          const c = d.createObjectStore("checkups", { keyPath: "id" });
          c.createIndex("plantId", "plantId");
        };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => bad(r.error);
      });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((ok, bad) => {
      const t = d.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => ok(out && "result" in out ? out.result : out);
      t.onerror = () => bad(t.error);
    });
  }
  const allPlants = () => tx("plants", "readonly", (s) => s.getAll());
  const putPlant = (p) => tx("plants", "readwrite", (s) => s.put(p));
  const putCheckup = (c) => tx("checkups", "readwrite", (s) => s.put(c));
  const checkupsOf = (plantId) => tx("checkups", "readonly", (s) => s.index("plantId").getAll(plantId));
  async function removePlant(id) {
    const cs = await checkupsOf(id);
    await tx("checkups", "readwrite", (s) => cs.forEach((c) => s.delete(c.id)));
    await tx("plants", "readwrite", (s) => s.delete(id));
  }

  // ---------- helpers ----------
  const RANK = { critical: 0, needs_care: 1, in_the_pink: 2 };
  const LABEL = { in_the_pink: "🌸 In the pink", needs_care: "🩹 Needs care", critical: "🚨 Critical" };
  const safe = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const title = (s) => { const t = String(s || "").trim(); return t ? t[0].toUpperCase() + t.slice(1) : "Plant"; };
  const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L} ]/gu, " ").replace(/\s+/g, " ").trim();
  const when = (t) => (typeof ago === "function" ? ago(t) : new Date(t).toLocaleDateString());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const img = (b64) => (b64 ? `data:image/jpeg;base64,${b64}` : "");
  let recheckId = null; // set by "Re-check": the next diagnosis is filed under this plant whatever it's called

  // ---------- re-check reminders (iPhone app only: @capacitor/local-notifications) ----------
  const LN = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
  const isDemo = () => typeof state !== "undefined" && state.demo;
  const tell = (m) => (typeof toast === "function" ? toast(m) : null);
  async function remind(p, days) {
    const ln = LN();
    if (!ln) return;
    try {
      const perm = await ln.requestPermissions();
      if (perm && perm.display && perm.display !== "granted") return tell("Turn on notifications for Pink Thumb in Settings to get reminders");
      const at = new Date(Date.now() + (isDemo() ? 10_000 : days * 86_400_000));
      await ln.schedule({
        notifications: [{
          id: Math.floor(Date.now() / 1000) % 2147483647,
          title: `Time to re-check your ${p.name.toLowerCase()} 🌸`,
          body: `It's been ${days} day${days === 1 ? "" : "s"}. Snap it from the same angle and see if it's getting better.`,
          schedule: { at },
          extra: { plantId: p.id },
        }],
      });
      tell(isDemo() ? "Reminder set (demo: in 10 seconds)" : `Reminder set for ${at.toLocaleDateString(undefined, { weekday: "long" })}`);
    } catch (e) {
      tell("Couldn't set the reminder");
    }
  }
  function remindButton(p, days) {
    if (!LN()) return null;
    const b = document.createElement("button");
    b.className = "ghost g-remind";
    b.textContent = `⏰ Remind me to re-check in ${days} day${days === 1 ? "" : "s"}`;
    b.onclick = async () => {
      b.disabled = true;
      await remind(p, days);
      b.textContent = "⏰ Reminder set";
    };
    return b;
  }
  if (LN()) LN().addListener("localNotificationActionPerformed", (a) => {
    const id = a && a.notification && a.notification.extra && a.notification.extra.plantId;
    if (id) openPlant(id);
  });

  async function fileCheckup(entry, fullPhoto) {
    const d = entry.result || {};
    const typed = norm(entry.ask && entry.ask.plant_name);
    const named = norm(d.plant);
    const plants = await allPlants();
    let p = recheckId && plants.find((x) => x.id === recheckId);
    if (!p)
      p = plants.find((x) => {
        const n = norm(x.name);
        return [typed, named].some((m) => m && m !== "unknown plant" && (m === n || m.includes(n) || n.includes(m)));
      });
    const rawTyped = String((entry.ask && entry.ask.plant_name) || "").trim();
    if (!p) p = { id: uid(), name: title(typed && typed !== "unknown plant" ? rawTyped : d.plant || "My plant"), createdAt: entry.at };
    const prevStatus = p.lastStatus;
    Object.assign(p, {
      lastAt: entry.at,
      lastStatus: d.status,
      prevStatus: prevStatus || null,
      thumb: entry.thumb,
      photo: fullPhoto || p.photo || entry.thumb,
      spot: (entry.ask && entry.ask.spot) || p.spot || null,
      count: (p.count || 0) + 1,
    });
    await putPlant(p);
    await putCheckup({ id: uid(), plantId: p.id, at: entry.at, ask: entry.ask || {}, thumb: entry.thumb, photo: fullPhoto || entry.thumb, result: d });
    recheckId = null;
    return p;
  }

  // ---------- styles + screens ----------
  const style = document.createElement("style");
  style.textContent = `
    #historyBtn { display: none !important; }
    .plants-btn { border: 2px solid var(--pink-300, #ff98c4); background: rgba(255,255,255,.7); border-radius: 999px; padding: 6px 12px;
      min-height: 40px; font: inherit; font-weight: 700; color: var(--pink-700, #c2185b); }
    .g-sub { color: #a0647f; margin: -6px 0 14px; }
    .g-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .g-card { border: 0; padding: 0; text-align: left; background: #fff; border-radius: 20px; overflow: hidden; font: inherit; color: inherit;
      box-shadow: 0 6px 18px rgba(194, 24, 91, .1); cursor: pointer; }
    .g-card img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; background: var(--pink-100, #ffe1ee); }
    .g-card .g-body { padding: 10px 12px 12px; }
    .g-card b { display: block; font-size: 16px; color: var(--pink-900, #5c1a3b); }
    .g-card small { display: block; color: #a0647f; font-size: 12px; margin-top: 4px; }
    .g-card .status { font-size: 11px; padding: 4px 8px; margin-top: 6px; }
    .g-empty { text-align: center; padding: 36px 16px; color: #a0647f; }
    .g-empty div { font-size: 54px; }
    .g-hero { position: relative; border-radius: 24px; overflow: hidden; }
    .g-hero img { display: block; width: 100%; aspect-ratio: 4/3; object-fit: cover; }
    .g-hero .g-cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 16px; color: #fff;
      background: linear-gradient(transparent, rgba(92, 26, 59, .75)); }
    .g-hero h2 { margin: 6px 0 0; color: #fff; }
    .g-recheck { width: 100%; margin: 14px 0 6px; }
    .g-tl { margin-top: 10px; }
    .g-item { display: flex; gap: 12px; width: 100%; border: 0; text-align: left; background: #fff; border-radius: 18px; padding: 10px;
      margin-top: 10px; font: inherit; color: inherit; box-shadow: 0 4px 12px rgba(194, 24, 91, .07); cursor: pointer; }
    .g-item img { width: 72px; height: 72px; border-radius: 14px; object-fit: cover; flex: none; }
    .g-item b { display: block; color: var(--pink-900, #5c1a3b); }
    .g-item small { display: block; color: #a0647f; font-size: 12px; margin-top: 3px; line-height: 1.35; }
    .g-item .status { font-size: 11px; padding: 3px 8px; }
    .g-saved { display: none; align-items: center; gap: 10px; width: 100%; border: 1.5px dashed var(--pink-300, #ff98c4); background: #fff7fb;
      border-radius: 16px; padding: 10px 12px; margin: 4px 0 12px; font: inherit; color: var(--pink-700, #c2185b); font-weight: 700; text-align: left; cursor: pointer; }
    .g-saved.on { display: flex; }
    .g-last { display: flex; gap: 12px; align-items: center; background: #fff; border: 1.5px solid var(--pink-200, #ffc2dd); border-radius: 18px;
      padding: 10px 12px; margin: 0 0 12px; }
    .g-last img { width: 56px; height: 56px; border-radius: 12px; object-fit: cover; flex: none; }
    .g-last small { display: block; color: #a0647f; }
    .g-remove { margin-top: 18px; width: 100%; }
    .g-remind { width: 100%; margin: 0 0 12px; }
    .g-gal { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; border-radius: 24px; overflow: hidden; margin-top: 6px; }
    .g-tile { position: relative; border: 0; padding: 0; aspect-ratio: 3 / 4; overflow: hidden; background: rgba(255, 255, 255, .4);
      font: inherit; color: #fff; text-align: left; cursor: pointer; }
    .g-tile:first-child { grid-column: 1 / -1; aspect-ratio: 4 / 3; }
    .g-tile img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .3s; }
    .g-tile:active img { transform: scale(1.04); }
    .g-ov { position: absolute; left: 0; right: 0; bottom: 0; padding: 30px 12px 10px; background: linear-gradient(transparent, rgba(40, 10, 42, .74)); }
    .g-tile b { display: block; font-size: 16px; color: #fff; letter-spacing: -.01em; }
    .g-tile:first-child b { font-size: 22px; }
    .g-tile small { display: block; font-size: 12px; color: rgba(255, 255, 255, .9); margin-top: 2px; }
    .g-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; background: #fff; }
    .g-dot.in_the_pink { background: #ffbaff; } .g-dot.needs_care { background: #ffb347; } .g-dot.critical { background: #ff5a5a; }
    .g-shots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; border-radius: 18px; overflow: hidden; margin-top: 8px; }
    .g-shot { position: relative; border: 0; padding: 0; aspect-ratio: 1; overflow: hidden; background: rgba(255, 255, 255, .4); cursor: pointer; }
    .g-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .g-shot span { position: absolute; left: 6px; bottom: 6px; font-size: 11px; font-weight: 650; color: #fff; background: rgba(40, 10, 42, .55);
      padding: 2px 7px; border-radius: 999px; }
    .g-hero img, #resultPhoto, #marked, .preview-pair img, .rp-art img { cursor: zoom-in; }
    .g-tlbtn { width: 100%; margin: 10px 0 0; }
    .g-tline { position: relative; margin: 10px 0 0; padding-left: 24px; }
    .g-tline::before { content: ""; position: absolute; left: 7px; top: 8px; bottom: 8px; width: 2px; border-radius: 1px; background: rgba(138, 42, 141, .2); }
    .g-tent { position: relative; margin-bottom: 22px; }
    .g-tent::before { content: ""; position: absolute; left: -22px; top: 3px; width: 14px; height: 14px; border-radius: 50%; box-sizing: border-box;
      background: #fff; border: 3px solid var(--pink-400, #e88ae8); }
    .g-tent.in_the_pink::before { border-color: var(--pink-500, #b533b5); }
    .g-tent.needs_care::before { border-color: #ef8a1f; }
    .g-tent.critical::before { border-color: #c62828; }
    .g-tdate { font-size: 14px; font-weight: 700; color: var(--pink-700, #8a2a8d); }
    .g-tdate small { font-weight: 500; color: var(--muted, #74467a); margin-left: 6px; font-size: 13px; }
    .g-tphoto { display: block; width: 100%; border: 0; padding: 0; margin-top: 8px; border-radius: 20px; overflow: hidden; aspect-ratio: 4 / 3;
      background: rgba(255, 255, 255, .4); cursor: zoom-in; box-shadow: 0 8px 24px rgba(122, 40, 128, .14); }
    .g-tphoto img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .g-tmeta { display: flex; align-items: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; font-size: 14px; }
    .g-tmeta .status { font-size: 12px; padding: 4px 9px; }
    .g-tscore { font-weight: 700; color: var(--pink-900, #3d1742); }
    .g-tdelta { font-weight: 700; color: var(--pink-700, #8a2a8d); }
    .g-tdelta.down { color: #c62828; }
    .g-tsum { font-size: 14px; color: var(--pink-900, #3d1742); margin-top: 4px; line-height: 1.35; }
    .gv { position: fixed; inset: 0; z-index: 45; background: rgba(18, 7, 18, .96); display: flex; flex-direction: column; animation: rise .2s ease-out; }
    .gv-top { position: absolute; top: calc(env(safe-area-inset-top) + 10px); left: 14px; right: 14px; display: flex; justify-content: space-between;
      align-items: center; z-index: 2; color: #fff; }
    .gv-x { width: 40px; height: 40px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .2); color: #fff; font-size: 18px; }
    .gv-count { font-size: 13px; font-weight: 600; opacity: .8; }
    .gv-strip { flex: 1; display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; min-height: 0; }
    .gv-strip::-webkit-scrollbar { display: none; }
    .gv-slide { flex: 0 0 100%; scroll-snap-align: center; display: flex; align-items: center; justify-content: center;
      padding: calc(env(safe-area-inset-top) + 60px) 10px 8px; }
    .gv-slide img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 14px; }
    .gv-cap { padding: 10px 18px calc(env(safe-area-inset-bottom) + 16px); color: #fff; min-height: 90px; }
    .gv-cap b { display: block; font-size: 17px; }
    .gv-cap small { display: block; opacity: .8; font-size: 13px; margin-top: 3px; line-height: 1.35; }
    .gv-open { margin-top: 12px; width: 100%; min-height: 48px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, .4);
      background: rgba(255, 255, 255, .16); color: #fff; font: inherit; font-weight: 650; }`;
  document.head.appendChild(style);

  const main = document.querySelector("main");
  const listScreen = document.createElement("section");
  listScreen.className = "screen";
  listScreen.id = "s-plants";
  listScreen.hidden = true;
  const plantScreen = document.createElement("section");
  plantScreen.className = "screen";
  plantScreen.id = "s-plant";
  plantScreen.hidden = true;
  const timelineScreen = document.createElement("section");
  timelineScreen.className = "screen";
  timelineScreen.id = "s-timeline";
  timelineScreen.hidden = true;
  main.append(listScreen, plantScreen, timelineScreen);

  // header button: 🪴 My plants (N)
  const hb = document.getElementById("historyBtn");
  const btn = document.createElement("button");
  btn.className = "plants-btn";
  btn.setAttribute("aria-label", "My plants");
  btn.hidden = true;
  if (hb) hb.after(btn);
  btn.onclick = () => openList();
  async function refreshBtn() {
    const n = (await allPlants()).length;
    btn.hidden = n === 0;
    btn.textContent = `🪴 ${n}`;
  }

  // "Saved to My plants" chip on the result, and the "last time" banner on the ask screen
  const saved = document.createElement("button");
  saved.className = "g-saved";
  const progressEl = document.getElementById("progress") || document.getElementById("summary");
  if (progressEl) progressEl.after(saved);
  const last = document.createElement("div");
  last.className = "g-last";
  last.hidden = true;
  const photoCard = document.getElementById("photoCard");
  if (photoCard) photoCard.before(last);

  // ---------- full-screen photo viewer: swipe between photos; "Open full checkup" when there is one ----------
  const viewer = document.createElement("div");
  viewer.className = "gv";
  viewer.hidden = true;
  viewer.innerHTML = `<div class="gv-top"><span class="gv-count"></span><button class="gv-x" aria-label="Close">✕</button></div>
    <div class="gv-strip"></div><div class="gv-cap"><b></b><small></small><button class="gv-open">Open full checkup</button></div>`;
  document.body.appendChild(viewer);
  const strip = viewer.querySelector(".gv-strip");
  let slidesNow = [];
  function caption(i) {
    const it = slidesNow[i] || {};
    viewer.querySelector(".gv-count").textContent = slidesNow.length > 1 ? `${i + 1} of ${slidesNow.length}` : "";
    viewer.querySelector(".gv-cap b").textContent = it.title || "";
    viewer.querySelector(".gv-cap small").textContent = it.sub || "";
    const ob = viewer.querySelector(".gv-open");
    ob.hidden = !it.open;
    ob.onclick = () => { viewer.hidden = true; it.open(); };
  }
  function openViewer(items, start) {
    slidesNow = items.filter((x) => x && x.src);
    if (!slidesNow.length) return;
    strip.innerHTML = slidesNow.map((it) => `<div class="gv-slide"><img src="${safe(it.src)}" alt=""></div>`).join("");
    viewer.hidden = false;
    const i = Math.max(0, Math.min(slidesNow.length - 1, start || 0));
    requestAnimationFrame(() => { strip.scrollLeft = i * strip.clientWidth; });
    caption(i);
  }
  strip.addEventListener("scroll", () => caption(Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth))), { passive: true });
  viewer.querySelector(".gv-x").onclick = () => (viewer.hidden = true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") viewer.hidden = true; });
  window.openPhotoViewer = openViewer;
  // Tap a plant photo on the result screen (or the Back-in-the-pink pair, or a repot step) to see it full screen.
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const hit = t.closest("#resultPhoto, #marked, .preview-pair img, .rp-art img");
    if (!hit) return;
    const plantName = (document.getElementById("resultPlant") || {}).textContent || "Your plant";
    if (hit.id === "resultPhoto" || hit.id === "marked") {
      const marked = document.getElementById("markedImg");
      const res = document.getElementById("resultPhoto");
      const src = (marked && marked.getAttribute("src")) || (res && res.getAttribute("src"));
      return openViewer([{ src, title: plantName }], 0);
    }
    const imgs = [...hit.closest(".preview-pair, .rp-steps, body").querySelectorAll(hit.matches(".rp-art img") ? ".rp-art img" : ".preview-pair img")];
    openViewer(imgs.map((im) => ({ src: im.getAttribute("src"), title: im.alt || plantName })), imgs.indexOf(hit));
  });

  async function openList() {
    const plants = (await allPlants()).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    listScreen.innerHTML =
      `<h2>My plants</h2>` +
      (plants.length
        ? `<div class="g-gal">${plants
            .map((p) => {
              const trend = p.prevStatus == null ? "" : RANK[p.lastStatus] > RANK[p.prevStatus] ? " · ↑ better" : RANK[p.lastStatus] < RANK[p.prevStatus] ? " · ↓ worse" : "";
              return `<button class="g-tile" data-id="${safe(p.id)}"><img src="${img(p.photo || p.thumb)}" alt="${safe(p.name)}"><div class="g-ov">
                <b>${safe(p.name)}</b><small><i class="g-dot ${safe(p.lastStatus)}"></i>${LABEL[p.lastStatus] ?? ""} · ${p.count || 1} photo${(p.count || 1) > 1 ? "s" : ""}${trend}</small></div></button>`;
            })
            .join("")}</div>`
        : `<div class="g-empty"><div>🪴</div>No plants yet. Check one and it's saved here.</div>`) +
      `<div class="bar-spacer"></div>`;
    for (const c of listScreen.querySelectorAll(".g-tile")) c.onclick = () => openPlant(c.dataset.id);
    // Plants saved before the plant record kept a full photo: show their newest checkup's full photo instead.
    for (const p of plants.filter((x) => !x.photo)) {
      checkupsOf(p.id).then((cs) => {
        const best = cs.sort((a, b) => b.at - a.at).find((c) => c.photo);
        const el = best && listScreen.querySelector(`.g-tile[data-id="${CSS.escape(p.id)}"] img`);
        if (el) el.src = img(best.photo);
      }).catch(() => {});
    }
    show("s-plants");
  }

  // Every photo of one plant, newest first, on a line: date, the photo (tap to view), status, health score and its change.
  function openTimeline(p, cs, slides) {
    const score = (c) => (c.result && Number.isFinite(Number(c.result.health_score)) ? Math.round(Number(c.result.health_score)) : null);
    const first = cs.length ? cs[cs.length - 1].at : p.createdAt;
    timelineScreen.innerHTML = `
      <h2>${safe(p.name)} · timeline</h2>
      <p class="g-sub">${cs.length} photo${cs.length === 1 ? "" : "s"} since ${safe(new Date(first).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</p>
      <div class="g-tline">${cs
        .map((c, i) => {
          const sc = score(c);
          const prev = cs[i + 1] ? score(cs[i + 1]) : null;
          const delta = sc != null && prev != null ? sc - prev : null;
          const d = new Date(c.at);
          return `<div class="g-tent ${safe(c.result.status)}">
            <div class="g-tdate">${safe(d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }))}<small>${safe(when(c.at))}</small></div>
            <button class="g-tphoto" data-i="${i}"><img src="${img(c.photo || c.thumb)}" alt="${safe(p.name)}, ${safe(d.toLocaleDateString())}"></button>
            <div class="g-tmeta"><span class="status ${safe(c.result.status)}">${LABEL[c.result.status] ?? ""}</span>
              ${sc != null ? `<span class="g-tscore">${sc}/100</span>` : ""}
              ${delta ? `<span class="g-tdelta ${delta < 0 ? "down" : ""}">${delta > 0 ? "▲ +" : "▼ "}${delta}</span>` : ""}</div>
            ${c.result.summary ? `<div class="g-tsum">${safe(c.result.summary)}</div>` : ""}
          </div>`;
        })
        .join("")}</div>
      <div class="bar-spacer"></div>`;
    for (const b of timelineScreen.querySelectorAll(".g-tphoto")) b.onclick = () => openViewer(slides, Number(b.dataset.i));
    show("s-timeline");
  }

  async function openPlant(id) {
    const p = (await allPlants()).find((x) => x.id === id);
    if (!p) return openList();
    const cs = (await checkupsOf(id)).sort((a, b) => b.at - a.at);
    const latest = cs[0];
    plantScreen.innerHTML = `
      <div class="g-hero"><img src="${img(latest ? latest.photo : p.thumb)}" alt="">
        <div class="g-cap"><span class="status ${safe(p.lastStatus)}">${LABEL[p.lastStatus] ?? ""}</span><h2>${safe(p.name)}</h2>
        <small>${cs.length} checkup${cs.length === 1 ? "" : "s"} since ${safe(new Date(p.createdAt).toLocaleDateString())}</small></div></div>
      <button class="primary g-recheck" id="gRecheck">📷 Re-check ${safe(p.name.toLowerCase())}</button>
      <button class="ghost g-tlbtn" id="gTimeline">🕒 Timeline · ${cs.length} photo${cs.length === 1 ? "" : "s"}</button>
      <h3>Photos <small>tap to view</small></h3>
      <div class="g-shots">${cs
        .map((c, i) => `<button class="g-shot" data-i="${i}"><img src="${img(c.photo || c.thumb)}" alt=""><span><i class="g-dot ${safe(c.result.status)}"></i>${safe(when(c.at))}</span></button>`)
        .join("")}</div>
      <button class="ghost g-remove" id="gRemove">Remove ${safe(p.name.toLowerCase())}</button>
      <div class="bar-spacer"></div>`;
    const slides = cs.map((c) => ({
      src: img(c.photo || c.thumb),
      title: `${LABEL[c.result.status] ?? ""} · ${when(c.at)}`,
      sub: c.result.summary || "",
      open: () => {
        renderResult({ at: c.at, ask: c.ask, thumb: c.thumb, result: c.result, _filed: true }, c.photo);
        show("s-result");
      },
    }));
    for (const it of plantScreen.querySelectorAll(".g-shot")) it.onclick = () => openViewer(slides, Number(it.dataset.i));
    plantScreen.querySelector("#gTimeline").onclick = () => openTimeline(p, cs, slides);
    const heroImg = plantScreen.querySelector(".g-hero img");
    if (heroImg && slides.length) heroImg.onclick = () => openViewer(slides, 0);
    plantScreen.querySelector("#gRecheck").onclick = () => recheck(p, latest);
    const days = (latest && latest.result && Number(latest.result.recheck_in_days)) || 3;
    const rb = remindButton(p, days);
    if (rb) plantScreen.querySelector("#gRecheck").after(rb);
    const rm = plantScreen.querySelector("#gRemove");
    rm.onclick = async () => {
      if (!rm.dataset.armed) {
        rm.dataset.armed = "1";
        rm.textContent = "Tap again to remove it and its photos";
        return;
      }
      await removePlant(p.id);
      await refreshBtn();
      openList();
    };
    show("s-plant");
  }

  function recheck(p, latest) {
    recheckId = p.id;
    const name = document.getElementById("plantName");
    if (name) name.value = p.name;
    last.innerHTML = `<img src="${img(latest ? latest.photo || latest.thumb : p.photo || p.thumb)}" alt=""><div><b>Re-checking ${safe(p.name.toLowerCase())}</b>
      <small>Last time (${safe(when(p.lastAt))}): ${LABEL[p.lastStatus] ?? ""}. Try the same angle so we can compare.</small></div>`;
    last.hidden = false;
    show("s-ask");
    const cam = document.getElementById("photoCam");
    if (cam) cam.click();
  }

  // ---------- hook into results ----------
  const base = renderResult;
  window.renderResult = function (entry, fullPhoto) {
    base(entry, fullPhoto);
    saved.className = "g-saved";
    const staleRemind = document.querySelector(".g-saved + .g-remind");
    if (staleRemind) staleRemind.remove();
    // A fresh diagnosis comes with the full photo and a timestamp from just now; reopening an old one doesn't.
    const fresh = fullPhoto && entry && entry.at && Date.now() - entry.at < 60000 && !entry._filed;
    if (!fresh) return;
    entry._filed = true;
    last.hidden = true;
    fileCheckup(entry, fullPhoto)
      .then(async (p) => {
        saved.innerHTML = `🪴 <span>Saved to My plants: <b>${safe(p.name)}</b> · ${p.count} checkup${p.count > 1 ? "s" : ""}</span>`;
        saved.className = "g-saved on";
        saved.onclick = () => openPlant(p.id);
        const old = document.querySelector(".g-saved + .g-remind");
        if (old) old.remove();
        const rb = remindButton(p, Number(entry.result && entry.result.recheck_in_days) || 3);
        if (rb) saved.after(rb);
        await refreshBtn();
      })
      .catch(() => {});
  };

  // Bring in checkups saved before My plants existed (app.js's itp-history), once.
  (async () => {
    try {
      if (!localStorage.getItem("itp-garden-imported") && typeof loadHistory === "function" && (await allPlants()).length === 0) {
        for (const e of loadHistory().slice().reverse()) if (e && e.result) await fileCheckup(e, null);
      }
      localStorage.setItem("itp-garden-imported", "1");
    } catch {}
    refreshBtn();
  })();
})();
