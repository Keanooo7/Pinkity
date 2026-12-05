// Seeded responses for ?demo=1 (CONTRACT.md: every endpoint accepts it) and for offline tests.

export const demoZone = { zip: "94401", zone: "10a", temperature_range: "30 to 35" };

// A 6x4 balcony: left two columns full sun, middle two partial, right two shade.
export const demoPlan = {
  plan_id: "pl_demo",
  zone: "10a",
  placements: [
    { x: 0, y: 0, plant: "Cherry tomato", emoji: "🍅", why: "Needs 6+ h of sun; thrives in 10a's mild winters" },
    { x: 1, y: 0, plant: "Basil", emoji: "🌿", why: "Loves heat and sits well next to tomatoes" },
    { x: 0, y: 1, plant: "Strawberry", emoji: "🍓", why: "Fruits best in full sun; does well in containers" },
    { x: 1, y: 1, plant: "Jalapeño", emoji: "🌶️", why: "Sun-hungry and compact enough for a balcony pot" },
    { x: 0, y: 2, plant: "Rosemary", emoji: "🌿", why: "Drought tolerant, perennial in 10a" },
    { x: 1, y: 2, plant: "Marigold", emoji: "🌼", why: "Deters pests around the tomatoes" },
    { x: 0, y: 3, plant: "Thyme", emoji: "🌿", why: "Hardy in full sun and poor soil" },
    { x: 1, y: 3, plant: "Bush beans", emoji: "🫘", why: "Fast and productive in full sun" },
    { x: 2, y: 0, plant: "Rainbow chard", emoji: "🥬", why: "Handles 2–6 h of sun; pink and yellow stems" },
    { x: 3, y: 0, plant: "Radish", emoji: "🌱", why: "Quick crop that tolerates partial sun" },
    { x: 2, y: 1, plant: "Dianthus ('pinks')", emoji: "🌸", why: "Blooms pink most of the year in 10a" },
    { x: 3, y: 1, plant: "Lettuce", emoji: "🥬", why: "Bolts less with some afternoon shade" },
    { x: 2, y: 2, plant: "Parsley", emoji: "🌿", why: "Happy with a few hours of sun" },
    { x: 3, y: 2, plant: "Green onion", emoji: "🧅", why: "Easy and tolerant of partial sun" },
    { x: 2, y: 3, plant: "Cilantro", emoji: "🌿", why: "Prefers cooler partial sun; slower to bolt" },
    { x: 3, y: 3, plant: "Spinach", emoji: "🥬", why: "Cool-season green that likes partial sun" },
    { x: 4, y: 0, plant: "Mint", emoji: "🌱", why: "Grows in shade; keep it in its own pot" },
    { x: 5, y: 0, plant: "Fuchsia", emoji: "🌺", why: "Shade-loving with pink blooms" },
    { x: 4, y: 1, plant: "Pothos", emoji: "🪴", why: "Thrives in indirect light" },
    { x: 5, y: 1, plant: "Begonia", emoji: "🌸", why: "Pink flowers in shade" },
    { x: 4, y: 2, plant: "Ferns", emoji: "🌿", why: "Made for indirect light" },
    { x: 5, y: 2, plant: "Impatiens", emoji: "🌸", why: "Colour for shady corners" },
    { x: 4, y: 3, plant: "Pink oyster mushroom", emoji: "🍄", why: "Grows in a shaded kit, no sun needed" },
    { x: 5, y: 3, plant: "Calathea", emoji: "🪴", why: "Patterned leaves, likes low light" },
  ],
  companions: [
    { plants: ["Cherry tomato", "Basil"], why: "Basil repels pests and is said to improve the flavour" },
    { plants: ["Cherry tomato", "Marigold"], why: "Marigolds deter nematodes and whiteflies" },
    { plants: ["Radish", "Lettuce"], why: "Radishes come up fast and loosen the soil for lettuce" },
  ],
  avoid: [
    { plant: "Rhubarb", why: "Needs winter chill that zone 10a doesn't get" },
    { plant: "Fennel", why: "Stunts most neighbours, including tomatoes and beans" },
    { plant: "Tulips", why: "Won't rebloom without a cold winter in 10a" },
  ],
  pink_pick: { plant: "Dianthus ('pinks')", why: "Handles partial sun and blooms pink most of the year in 10a" },
};

export const demoDiagnosis = {
  plant: "Basil",
  status: "needs_care",
  summary: "Yellowing lower leaves and droop point to overwatering.",
  causes: ["Soil staying wet", "Pot without drainage"],
  fixes: ["Water only when the top 2 cm is dry", "Move to a pot with drainage holes", "Pinch off yellow leaves"],
  confidence: 0.78,
};
