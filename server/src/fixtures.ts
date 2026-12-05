// Seeded responses for ?demo=1 (CONTRACT.md: every endpoint accepts it) and for offline tests.

export const demoZone = { zip: "94401", zone: "10a", temperature_range: "30 to 35" };

export const demoDiagnosis = {
  plant: "Basil",
  status: "needs_care",
  summary: "Yellowing lower leaves and droop point to overwatering.",
  causes: ["Soil staying wet", "Pot without drainage"],
  fixes: ["Water only when the top 2 cm is dry", "Move to a pot with drainage holes", "Pinch off yellow leaves"],
  confidence: 0.78,
  checks: [
    { cause: "Overwatering", confidence: "high", how_to_check: "Push a finger 2 cm into the soil: wet and cold means overwatered." },
    { cause: "Poor drainage", confidence: "medium", how_to_check: "Lift the pot: no holes underneath, or water pooling in the saucer, means it can't drain." },
    { cause: "Too little light", confidence: "low", how_to_check: "Count the hours of direct sun the spot gets; basil wants 6+." },
  ],
  do_today: ["Skip watering until the top 2 cm is dry", "Empty the saucer", "Pinch off the yellow leaves"],
  see_expert_if: "New growth also yellows or the stems turn black and soft at the soil line.",
  context: { zone: "10a", weather: "Today 61°F / 47°F, partly cloudy" },
};
