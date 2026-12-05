// Back arrow + a screen that always fits.
// - A ‹ back button in the header on every screen but the home (ask) screen. It remembers where you came from:
//   My plants → a plant → its timeline → a checkup, and back the same way. Home clears the trail.
// - No accidental zoom: the viewport is locked in index.html, and pinch gestures are ignored here (theme.css stops
//   double-tap zoom and sideways drift).
(function () {
  if (typeof show !== "function") return;

  document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
  document.addEventListener("gesturechange", (e) => e.preventDefault(), { passive: false });

  const style = document.createElement("style");
  style.textContent = `
    .back-btn { flex: none; width: 40px; height: 40px; margin-right: 2px; border-radius: 50%; border: 1px solid var(--glass-line, rgba(255,255,255,.7));
      background: var(--glass, rgba(255,255,255,.42)); -webkit-backdrop-filter: var(--blur, blur(18px)); backdrop-filter: var(--blur, blur(18px));
      color: var(--pink-700, #8a2a8d); font-size: 26px; line-height: 1; padding: 0 0 3px; display: flex; align-items: center; justify-content: center; }
    .back-btn[hidden] { display: none !important; }`;
  document.head.appendChild(style);

  const header = document.querySelector("header.top");
  const back = document.createElement("button");
  back.className = "back-btn";
  back.setAttribute("aria-label", "Back");
  back.textContent = "‹";
  back.hidden = true;
  if (header) header.prepend(back);

  const trail = [];
  const base = show;
  let going = false;
  window.show = function (id) {
    const from = typeof state !== "undefined" ? state.screen : null;
    if (id === "s-ask") trail.length = 0;
    else if (!going && from && from !== id) trail.push(from);
    base(id);
    back.hidden = id === "s-ask";
  };
  back.onclick = () => {
    const prev = trail.pop() || "s-ask";
    going = true;
    try {
      window.show(prev);
    } finally {
      going = false;
    }
  };
})();
