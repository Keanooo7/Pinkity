// Seeded responses for ?demo=1 (CONTRACT.md: every endpoint accepts it) and for offline tests.

export const demoZone = { zip: "94401", zone: "10a", temperature_range: "30 to 35" };

export const demoSpot = {
  kind: "balcony",
  sun: "partial",
  direct_sun_hours: 3,
  light_summary: "An east-facing balcony: bright morning sun, shaded from early afternoon.",
  hazards: ["Saucer under the pot is holding water", "Glass railing reflects heat at midday"],
  notes: "East-facing balcony with about 4 h of morning sun; the saucer is holding standing water.",
  confidence: 0.74,
  facing: { heading: 95, compass: "E" },
  sun_path: { hours: 2.5, window: "8:18am–10:42am solar time", peak_altitude: 30 },
};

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
  plan: [
    { day: 1, step: "Skip watering, empty the saucer and move it out of the cold draft." },
    { day: 3, step: "Push a finger 2 cm into the soil: water only if it's dry." },
    { day: 7, step: "Pinch off the yellow leaves; new top growth should be bright green." },
    { day: 14, step: "Feed with half-strength fertiliser if the new leaves look pale." },
  ],
  recheck_in_days: 7,
  health_score: 58,
  marks: [
    { x: 0.32, y: 0.62, label: "Yellow lower leaf" },
    { x: 0.66, y: 0.7, label: "Wet, dark soil" },
  ],
  context: { zone: "10a", weather: "Today 61°F / 47°F, partly cloudy" },
};

// plant.preview@1 demo: a bundled image served from web/.
export const demoPreview = { image_url: "preview-demo.jpg", plant: "Basil", width: 768, height: 1024 };

// care.sources@1 demo (the contract's sample).
export const demoSources = {
  sources: [
    { title: "Basil diseases and disorders", url: "https://extension.example.edu/basil", snippet: "Yellowing lower leaves on basil are most often caused by overwatering or poor drainage." },
  ],
};
