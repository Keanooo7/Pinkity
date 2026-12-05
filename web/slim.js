// Short result screen (the five testers' pain points): only what's needed, every extra one tap away.
//  - the answer is one sentence; "Do today" has at most 3 steps
//  - "Why it happened" opens on the top cause only; the rest sit under "Other possibilities (N)"
//  - the recovery plan drops its "Today" row (it repeats Do today)
//  - "Since your last checkup" hides when the health score already shows the trend
//  - 🔊 Listen sits next to Share; the expert sources move inside "Why it happened"; the Runware caption goes
// Loaded last: it wraps renderResult and trims what app.js and the add-ons drew. app.js is untouched.
(function () {
  if (typeof renderResult !== "function") return;
  const $ = (id) => document.getElementById(id);

  const style = document.createElement("style");
  style.textContent = `
    #s-result .others { margin-top: 6px; }
    #s-result .others > summary { list-style: none; cursor: pointer; padding: 10px 4px; font-weight: 650; font-size: 14px; color: var(--pink-700, #8a2a8d); }
    #s-result .others > summary::-webkit-details-marker { display: none; }
    #s-result .others > summary::after { content: " ⌄"; }
    #s-result .others[open] > summary::after { content: " ⌃"; }
    #s-result .row .xbtn { flex: 1; margin-top: 10px; min-height: 50px; font-size: 16px; }
    #s-result .more-body .xsrc { margin-top: 10px; }
    #previewNote { display: none; }`;
  document.head.appendChild(style);

  function firstSentence(t) {
    const s = String(t || "").trim();
    const m = s.match(/^(.+?[.!?])(\s|$)/);
    const one = m ? m[1] : s;
    const words = one.split(/\s+/);
    return words.length > 24 ? words.slice(0, 22).join(" ").replace(/[,;:]$/, "") + "…" : one;
  }

  function slim() {
    // 1. one-sentence answer
    const sum = $("summary");
    if (sum) sum.textContent = firstSentence(sum.textContent);

    // 2. at most 3 steps today
    const todos = document.querySelectorAll("#doToday .todo");
    todos.forEach((t, i) => (t.hidden = i >= 3));

    // 3. top cause only; the rest behind one tap
    const checks = $("checks");
    if (checks) {
      const causes = [...checks.querySelectorAll(":scope > details.cause")];
      if (causes.length > 1) {
        const others = document.createElement("details");
        others.className = "others";
        others.innerHTML = `<summary>Other possibilities (${causes.length - 1})</summary>`;
        causes.slice(1).forEach((c) => others.appendChild(c));
        checks.appendChild(others);
      }
    }

    // 4. the plan without its "Today" row (Do today already says it)
    const plan = $("plan");
    if (plan) {
      plan.querySelectorAll("li.today").forEach((li) => li.remove());
      const left = plan.querySelectorAll("li").length;
      const wrap = $("planWrap");
      if (wrap && !wrap.hidden) {
        if (!left) wrap.hidden = true;
        else {
          const rc = $("recheck");
          const m = rc && rc.textContent.match(/re-check in \d+ days?/);
          if (rc) rc.textContent = `${left} step${left === 1 ? "" : "s"}${m ? " · " + m[0] : ""}`;
        }
      }
    }

    // 5. one trend, not two
    const health = $("health");
    const prog = document.querySelector("#s-result .progress");
    if (prog && health && !health.hidden) prog.classList.remove("on");

    // 6. 🔊 Listen next to Share; sources inside "Why it happened"
    const row = document.querySelector("#s-result .row");
    const speak = document.querySelector("#s-result .xtra #xSpeak");
    if (row && speak) {
      row.querySelectorAll(".xbtn").forEach((b) => b !== speak && b.remove());
      speak.textContent = "🔊 Listen";
      row.prepend(speak);
    }
    const src = document.querySelector("#s-result .xtra #xSrc");
    const whyBody = document.querySelector("#moreWhy .more-body");
    if (src && whyBody) {
      whyBody.querySelectorAll(".xsrc.moved").forEach((x) => x !== src && x.remove());
      src.classList.add("moved", "open");
      whyBody.appendChild(src);
    }
    const box = document.querySelector("#s-result .xtra");
    if (box) box.hidden = !box.querySelector("button, .xsrc:not([hidden])");
  }

  const base = renderResult;
  window.renderResult = function (entry, fullPhoto) {
    base(entry, fullPhoto);
    try {
      slim();
    } catch (e) {
      console.error("slim", e);
    }
  };
})();
