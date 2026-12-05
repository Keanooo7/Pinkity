// Toxic-to-pets tag on the result: after the health check, a high-contrast pill next to the plant's name.
//   ⚠️ Toxic to cats & dogs  (dark, tap for one line on why)   ·   🐾 Pet-safe
// A short list of common plants, from the ASPCA's toxic / non-toxic plant lists (cats and dogs). A plant that isn't on
// the list gets no tag: better nothing than a guess. "& kids" is added only where eating it is a known risk to people.
(function () {
  if (typeof renderResult !== "function") return;

  // [match, who, kids, why]  who: "cd" cats & dogs, "c" cats (deadly), "safe"
  const PLANTS = [
    [/\blil(y|ies)\b|lilium|daylily|hemerocallis/i, "c", false, "Even a little pollen or leaf can cause kidney failure in cats."],
    [/peace lily|spathiphyllum/i, "cd", false, "Calcium oxalate crystals: mouth pain, drooling and vomiting if chewed."],
    [/pothos|devil'?s ivy|epipremnum/i, "cd", true, "Calcium oxalate crystals: mouth pain, drooling and vomiting if chewed."],
    [/philodendron/i, "cd", true, "Calcium oxalate crystals: mouth pain, drooling and vomiting if chewed."],
    [/monstera|swiss cheese/i, "cd", false, "Calcium oxalate crystals: mouth pain, drooling and vomiting if chewed."],
    [/dieffenbachia|dumb ?cane/i, "cd", true, "Calcium oxalate crystals: painful mouth swelling if chewed."],
    [/alocasia|elephant ear|caladium/i, "cd", true, "Calcium oxalate crystals: mouth pain and swelling if chewed."],
    [/aglaonema|chinese evergreen/i, "cd", false, "Calcium oxalate crystals: mouth pain and vomiting if chewed."],
    [/snake plant|sansevieria|dracaena trifasciata|mother.in.law/i, "cd", false, "Saponins: nausea, vomiting and diarrhea if eaten."],
    [/dracaena|corn plant|dragon tree/i, "cd", false, "Saponins: vomiting and drooling if eaten."],
    [/\baloe\b/i, "cd", false, "Saponins: vomiting and diarrhea if eaten."],
    [/jade|crassula/i, "cd", false, "Vomiting and a slow heart rate if eaten."],
    [/sago palm|cycas/i, "cd", true, "Severe liver damage; every part is poisonous."],
    [/english ivy|hedera/i, "cd", false, "Saponins: vomiting, drooling and diarrhea if eaten."],
    [/ficus|fiddle.?leaf|rubber (plant|tree)|weeping fig/i, "cd", false, "Irritating sap: mouth irritation and vomiting if chewed."],
    [/oleander/i, "cd", true, "Heart toxins; dangerous to people and pets."],
    [/azalea|rhododendron/i, "cd", true, "Heart and nerve toxins: vomiting, weakness."],
    [/tulip|daffodil|narcissus|hyacinth/i, "cd", true, "Bulbs are the most toxic: vomiting and diarrhea."],
    [/foxglove|digitalis|lily of the valley/i, "cd", true, "Heart toxins; dangerous to people and pets."],
    [/kalanchoe/i, "cd", false, "Heart toxins: vomiting and an abnormal heartbeat."],
    [/cyclamen|amaryllis|hydrangea|chrysanthemum|\bmums?\b|begonia|geranium|pelargonium/i, "cd", false, "Vomiting and drooling if eaten."],
    [/tomato/i, "cd", false, "Leaves and stems (not ripe fruit): drooling and stomach upset."],
    [/onion|garlic|chives|leek/i, "cd", false, "Damages red blood cells in cats and dogs."],
    [/spider plant|chlorophytum/i, "safe"],
    [/boston fern|nephrolepis/i, "safe"],
    [/calathea|maranta|prayer plant/i, "safe"],
    [/peperomia/i, "safe"],
    [/african violet|saintpaulia/i, "safe"],
    [/orchid|phalaenopsis/i, "safe"],
    [/areca|parlou?r palm|bamboo palm|ponytail palm/i, "safe"],
    [/money tree|pachira/i, "safe"],
    [/christmas cactus|schlumbergera/i, "safe"],
    [/haworthia/i, "safe"],
    [/cast iron plant|aspidistra/i, "safe"],
    [/\bbasil\b/i, "safe"],
    [/rosemary/i, "safe"],
    [/\brose\b|\broses\b|rosa\b/i, "safe"],
    [/sunflower/i, "safe"],
    [/strawberr/i, "safe"],
  ];

  const style = document.createElement("style");
  style.textContent = `
    .tox { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; border: 0; border-radius: 999px; padding: 5px 11px;
      font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
    .tox.bad { background: #3d1742; color: #fff; box-shadow: 0 4px 12px rgba(61, 23, 66, .3); }
    .tox.deadly { background: #b3122e; color: #fff; box-shadow: 0 4px 12px rgba(179, 18, 46, .3); }
    .tox.safe { background: rgba(255, 255, 255, .8); color: var(--pink-700, #8a2a8d); border: 1px solid rgba(255, 255, 255, .9); cursor: default; }
    .tox-why { margin: 8px 2px 0; font-size: 14px; line-height: 1.35; color: var(--pink-900, #3d1742); font-weight: 600; }`;
  document.head.appendChild(style);

  function lookup(name) {
    const n = String(name || "");
    if (!n.trim()) return null;
    // check the specific names (peace lily, snake plant…) before the broad ones (lily, dracaena)
    const order = [1, 2, 0].concat(PLANTS.map((_, i) => i).filter((i) => i > 2));
    for (const i of order) if (PLANTS[i][0].test(n)) return PLANTS[i];
    return null;
  }

  function tag(entry) {
    document.querySelectorAll("#s-result .tox, #s-result .tox-why").forEach((x) => x.remove());
    const d = (entry && entry.result) || {};
    const hit = lookup(`${d.plant || ""} ${(entry && entry.ask && entry.ask.plant_name) || ""}`);
    if (!hit) return;
    const [, who, kids, why] = hit;
    const pill = document.createElement("button");
    if (who === "safe") {
      pill.className = "tox safe";
      pill.textContent = "🐾 Pet-safe";
      pill.disabled = true;
    } else {
      pill.className = `tox ${who === "c" ? "deadly" : "bad"}`;
      pill.textContent = who === "c" ? "⚠️ Very toxic to cats" : `⚠️ Toxic to cats & dogs${kids ? " · kids" : ""}`;
      pill.setAttribute("aria-expanded", "false");
      pill.onclick = () => {
        const open = document.querySelector("#s-result .tox-why");
        if (open) return open.remove(), pill.setAttribute("aria-expanded", "false");
        const p = document.createElement("p");
        p.className = "tox-why";
        p.textContent = `${why} Keep it out of reach${kids ? " of pets and small children" : " of pets"}.`;
        const hero = document.getElementById("hero");
        if (hero) hero.after(p);
        pill.setAttribute("aria-expanded", "true");
      };
    }
    const name = document.getElementById("resultPlant");
    if (name) name.after(pill);
  }

  const base = renderResult;
  window.renderResult = function (entry, fullPhoto) {
    base(entry, fullPhoto);
    try {
      tag(entry);
    } catch (e) {
      console.error("toxic", e);
    }
  };
  window.petToxicity = lookup;
})();
