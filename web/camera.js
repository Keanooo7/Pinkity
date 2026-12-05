// Guided camera: a full-screen live camera (like a food-scanner app) that walks you through three shots:
//   1. the whole plant   2. a close-up of a leaf   3. the top soil
// The guide sits at the top, corner brackets frame the subject, chips at the bottom jump between Plant · Leaf · Soil ·
// Gallery, and a big shutter takes each shot. Leaf and soil can be skipped. The shots are combined into one labelled
// picture (plant.diagnose takes one image) and handed to app.js's onPhoto(), exactly like picking a photo.
// Only on phones and in the iOS app (desktop keeps the normal file picker; localStorage "itp-cam" = "1" forces it on).
// Without a live camera (no getUserMedia, or permission refused) the shutter opens the phone's own camera for each step.
(function () {
  const camLabel = document.querySelector("label.photo-btn.main");
  if (!camLabel || typeof onPhoto !== "function") return;
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const phone = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  if (!(native || phone || localStorage.getItem("itp-cam") === "1")) return;

  const STEPS = [
    { key: "plant", chip: "🪴 Plant", title: "The whole plant", hint: "Step back so the whole plant and its pot fit inside the frame." },
    { key: "leaf", chip: "🍃 Leaf", title: "Zoom in on a leaf", hint: "Get close to the leaf that looks worst. Fill the frame with it." },
    { key: "soil", chip: "🟤 Soil", title: "The top soil", hint: "Point down at the soil around the stem, close enough to see its texture." },
  ];

  const style = document.createElement("style");
  style.textContent = `
    .gc { position: fixed; inset: 0; z-index: 40; background: #120712; color: #fff; display: flex; flex-direction: column;
      font-family: inherit; -webkit-user-select: none; user-select: none; }
    .gc video, .gc .gc-still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .gc .gc-still { display: none; }
    .gc.fallback .gc-still { display: block; }
    .gc-top { position: relative; z-index: 2; padding: calc(env(safe-area-inset-top) + 10px) 14px 0; display: flex; gap: 10px; align-items: flex-start; }
    .gc-x { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .22); color: #fff; font-size: 18px;
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
    .gc-guide { flex: 1; padding: 10px 14px 12px; border-radius: 20px; background: rgba(40, 10, 42, .42); border: 1px solid rgba(255, 255, 255, .22);
      -webkit-backdrop-filter: blur(18px) saturate(160%); backdrop-filter: blur(18px) saturate(160%); }
    .gc-guide small { display: block; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #ffbaff; }
    .gc-guide b { display: block; font-size: 19px; margin-top: 2px; letter-spacing: -.01em; }
    .gc-guide span { display: block; font-size: 13px; opacity: .85; margin-top: 3px; line-height: 1.3; }
    .gc-dots { display: flex; gap: 6px; margin-top: 9px; }
    .gc-dots i { flex: 1; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, .28); }
    .gc-dots i.done { background: #ffbaff; }
    .gc-dots i.now { background: #fff; }
    .gc-frame { position: relative; z-index: 1; flex: 1; margin: 6% 12%; pointer-events: none; }
    .gc-frame i { position: absolute; width: 40px; height: 40px; border: 3px solid rgba(255, 255, 255, .95); }
    .gc-frame i:nth-child(1) { top: 0; left: 0; border-right: 0; border-bottom: 0; border-top-left-radius: 18px; }
    .gc-frame i:nth-child(2) { top: 0; right: 0; border-left: 0; border-bottom: 0; border-top-right-radius: 18px; }
    .gc-frame i:nth-child(3) { bottom: 0; left: 0; border-right: 0; border-top: 0; border-bottom-left-radius: 18px; }
    .gc-frame i:nth-child(4) { bottom: 0; right: 0; border-left: 0; border-top: 0; border-bottom-right-radius: 18px; }
    .gc.leaf .gc-frame { margin: 16% 18%; }
    .gc.soil .gc-frame { margin: 22% 12%; }
    .gc-bottom { position: relative; z-index: 2; padding: 0 12px calc(env(safe-area-inset-bottom) + 14px); }
    .gc-chips { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .gc-chips button { min-height: 58px; border: 1px solid rgba(255, 255, 255, .5); border-radius: 14px; background: rgba(255, 255, 255, .78);
      color: #3d1742; font: inherit; font-size: 12px; font-weight: 650; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 2px; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); position: relative; overflow: hidden; }
    .gc-chips button em { font-style: normal; font-size: 18px; line-height: 1; }
    .gc-chips button.on { background: #fff; box-shadow: 0 0 0 2px #ffbaff, 0 6px 18px rgba(0, 0, 0, .25); }
    .gc-chips button img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .9; }
    .gc-chips button.has span, .gc-chips button.has em { position: relative; z-index: 1; color: #fff; text-shadow: 0 1px 4px rgba(0, 0, 0, .7); }
    .gc-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; margin-top: 16px; }
    .gc-shutter { width: 76px; height: 76px; border-radius: 50%; border: 4px solid rgba(255, 255, 255, .9); background: #fff; background-clip: content-box;
      padding: 4px; transition: transform .1s; }
    .gc-shutter:active { transform: scale(.92); }
    .gc-side { justify-self: center; border: 0; background: rgba(255, 255, 255, .22); color: #fff; font: inherit; font-weight: 650; font-size: 14px;
      min-height: 42px; padding: 8px 16px; border-radius: 999px; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
    .gc-side[hidden] { display: block !important; visibility: hidden; }
    .gc-flash { position: absolute; inset: 0; z-index: 3; background: #fff; opacity: 0; pointer-events: none; transition: opacity .25s; }
    .gc-flash.on { opacity: .85; transition: none; }`;
  document.head.appendChild(style);

  const el = document.createElement("div");
  el.className = "gc";
  el.hidden = true;
  el.innerHTML = `
    <video playsinline muted autoplay></video>
    <img class="gc-still" alt="">
    <div class="gc-top">
      <button class="gc-x" aria-label="Close camera">✕</button>
      <div class="gc-guide"><small></small><b></b><span></span><div class="gc-dots"><i></i><i></i><i></i></div></div>
    </div>
    <div class="gc-frame"><i></i><i></i><i></i><i></i></div>
    <div class="gc-bottom">
      <div class="gc-chips">
        ${STEPS.map((s, i) => `<button data-i="${i}"><em>${s.chip.split(" ")[0]}</em><span>${s.chip.split(" ")[1]}</span></button>`).join("")}
        <button data-g="1"><em>🖼️</em><span>Gallery</span></button>
      </div>
      <div class="gc-row">
        <button class="gc-side gc-back">Back</button>
        <button class="gc-shutter" aria-label="Take photo"></button>
        <button class="gc-side gc-skip">Skip</button>
      </div>
    </div>
    <div class="gc-flash"></div>
    <input type="file" accept="image/*" capture="environment" hidden class="gc-cam">
    <input type="file" accept="image/*" hidden class="gc-lib">`;
  document.body.appendChild(el);

  const video = el.querySelector("video");
  const $q = (s) => el.querySelector(s);
  let stream = null;
  let step = 0;
  let shots = [null, null, null]; // canvases

  function render() {
    const s = STEPS[step];
    el.classList.remove("plant", "leaf", "soil");
    el.classList.add(s.key);
    $q(".gc-guide small").textContent = `Step ${step + 1} of 3`;
    $q(".gc-guide b").textContent = s.title;
    $q(".gc-guide span").textContent = s.hint;
    el.querySelectorAll(".gc-dots i").forEach((d, i) => (d.className = shots[i] ? "done" : i === step ? "now" : ""));
    el.querySelectorAll(".gc-chips button[data-i]").forEach((b) => {
      const i = Number(b.dataset.i);
      b.classList.toggle("on", i === step);
      b.classList.toggle("has", !!shots[i]);
      const old = b.querySelector("img");
      if (old) old.remove();
      if (shots[i]) {
        const img = document.createElement("img");
        img.src = shots[i].toDataURL("image/jpeg", 0.6);
        b.prepend(img);
      }
    });
    $q(".gc-back").hidden = step === 0;
    $q(".gc-skip").hidden = step === 0;
    $q(".gc-skip").textContent = step === 2 ? "Done" : "Skip";
  }

  async function open() {
    shots = [null, null, null];
    step = 0;
    el.hidden = false;
    el.classList.remove("fallback");
    render();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("no camera API");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      if (el.hidden) return stop();
      video.srcObject = stream;
      await video.play().catch(() => {});
    } catch (e) {
      el.classList.add("fallback"); // shutter opens the phone's camera instead
    }
  }

  function stop() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }
  function close() {
    stop();
    el.hidden = true;
  }

  function flash() {
    const f = $q(".gc-flash");
    f.classList.add("on");
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove("on")));
    if (navigator.vibrate) navigator.vibrate(15);
  }

  function frameFromVideo() {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return null;
    const c = document.createElement("canvas");
    const k = Math.min(1, 1280 / Math.max(w, h));
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    return c;
  }
  function frameFromFile(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = () => (URL.revokeObjectURL(url), resolve(null));
      img.src = url;
    });
  }

  function keep(c) {
    if (!c) return;
    shots[step] = c;
    flash();
    $q(".gc-still").src = c.toDataURL("image/jpeg", 0.7);
    const next = shots.findIndex((s, i) => !s && i > step);
    if (next === -1) return finish();
    step = next;
    render();
  }

  // Draw src into (x, y, w, h), cropped to fill.
  function cover(g, src, x, y, w, h) {
    const k = Math.max(w / src.width, h / src.height);
    const sw = w / k, sh = h / k;
    g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h);
  }
  function label(g, text, x, y) {
    g.font = "600 22px -apple-system, Helvetica, sans-serif";
    const w = g.measureText(text).width + 22;
    g.fillStyle = "rgba(61, 23, 66, .78)";
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, 34, 17);
    else g.rect(x, y, w, 34);
    g.fill();
    g.fillStyle = "#fff";
    g.fillText(text, x + 11, y + 24);
  }

  // One picture for the diagnosis: the plant on the left, leaf and soil stacked on the right, each labelled.
  function compose() {
    const [plant, leaf, soil] = shots;
    const extras = [leaf && ["LEAF CLOSE-UP", leaf], soil && ["TOP SOIL", soil]].filter(Boolean);
    if (!plant && !extras.length) return null;
    if (!extras.length) return plant;
    const main = plant || extras.shift()[1];
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 900;
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    const gap = 6;
    if (!extras.length) {
      cover(g, main, 0, 0, c.width, c.height);
    } else {
      const lw = Math.round(c.width * 0.6);
      cover(g, main, 0, 0, lw - gap / 2, c.height);
      const rh = (c.height - gap * (extras.length - 1)) / extras.length;
      extras.forEach(([name, src], i) => {
        const y = i * (rh + gap);
        cover(g, src, lw + gap / 2, y, c.width - lw - gap / 2, rh);
        label(g, name, lw + gap / 2 + 12, y + 12);
      });
    }
    if (plant) label(g, "WHOLE PLANT", 12, 12);
    return c;
  }

  function finish() {
    const c = compose();
    close();
    if (!c) return;
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], "checkup.jpg", { type: "image/jpeg" });
        onPhoto({ target: { files: [file], value: "" } });
      },
      "image/jpeg",
      0.88,
    );
  }

  // ---------- controls ----------
  $q(".gc-x").onclick = close;
  $q(".gc-shutter").onclick = () => {
    if (el.classList.contains("fallback")) return $q(".gc-cam").click();
    keep(frameFromVideo());
  };
  $q(".gc-skip").onclick = () => {
    if (step === 2) return finish();
    step++;
    render();
  };
  $q(".gc-back").onclick = () => {
    step = Math.max(0, step - 1);
    render();
  };
  el.querySelectorAll(".gc-chips button[data-i]").forEach((b) => (b.onclick = () => ((step = Number(b.dataset.i)), render())));
  $q(".gc-chips button[data-g]").onclick = () => $q(".gc-lib").click();
  for (const input of [$q(".gc-cam"), $q(".gc-lib")])
    input.addEventListener("change", async () => {
      const f = input.files && input.files[0];
      input.value = "";
      if (f) keep(await frameFromFile(f));
    });

  // "Take photo" (and garden.js's Re-check, which clicks it) opens the guided camera instead of the file picker.
  camLabel.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      open();
    },
    true,
  );
  window.openGuidedCamera = open;
})();
