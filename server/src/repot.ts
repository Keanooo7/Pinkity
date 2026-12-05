// plant.repot@1: a step-by-step repotting guide for the plant in the photo, illustrated like a LEGO instruction manual.
// One LLM call (TrustedRouter) writes the guide: pot, soil mix, 6-7 short steps, aftercare. One Runware request then
// draws every step in a single batch (one task per step). Without RUNWARE_API_KEY the steps come back without
// pictures and the app draws its own; without TRUSTEDROUTER_API_KEY use ?demo=1.
import { chatJSON, HttpError } from "./llm.ts";

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => str(x, 160)).filter(Boolean).slice(0, max) : []);

const SYSTEM = `You write repotting guides for complete beginners, like a LEGO instruction booklet: one small action per step.
Return only JSON:
{"plant": string,
 "when_to_repot": string (one sentence: the signs it's time, and the best season),
 "pot": {"size": string (e.g. "2 inches (5 cm) wider than the current pot"), "type": string, "drainage": string},
 "mix": [{"part": string, "percent": number, "why": string}] (2-4 parts summing to 100, the right substrate for THIS plant),
 "tools": [string] (3-5 items),
 "steps": [{"n": number, "title": string (max 5 words), "text": string (max 140 characters, one action, plain words),
            "picture": string (what the illustration shows: objects and the action, no words, max 25 words)}] (6-7 steps:
            prepare the mix, prepare the new pot, water and remove the plant, loosen and check roots, place at the right depth,
            fill and firm, water in),
 "aftercare": [string] (2-3 items),
 "avoid": [string] (1-2 common beginner mistakes)}
Use the plant's real needs (e.g. cactus: gritty fast-draining mix; fern: moisture-holding mix; basil: light, rich potting mix).
If it's sick, say whether to wait until it recovers in when_to_repot. Never invent brand names.`;

export async function repotGuide(body: any) {
  const plant = str(body?.plant, 60) || "houseplant";
  const status = str(body?.status, 20);
  const spot = body?.spot && typeof body.spot === "object" ? `${str(body.spot.kind, 20)}, ${str(body.spot.sun, 20)} sun` : "";
  const user =
    `Plant: ${plant}.` +
    (status ? ` Health today: ${status.replace(/_/g, " ")}.` : "") +
    (str(body?.summary, 300) ? ` Diagnosis: ${str(body.summary, 300)}.` : "") +
    (spot ? ` Lives on a ${spot}.` : "");
  const g = await chatJSON(process.env.DIAGNOSE_MODEL ?? "openai/gpt-5.4-mini", SYSTEM, user, 2500);

  const steps = (Array.isArray(g?.steps) ? g.steps : []).slice(0, 8).map((s: any, i: number) => ({
    n: i + 1,
    title: str(s?.title, 60) || `Step ${i + 1}`,
    text: str(s?.text, 220),
    picture: str(s?.picture, 240),
    image_url: null as string | null,
  }));
  if (!steps.length) throw new HttpError(502, "the model returned no steps");
  const out = {
    plant: str(g?.plant, 60) || plant,
    when_to_repot: str(g?.when_to_repot, 300),
    pot: { size: str(g?.pot?.size, 120), type: str(g?.pot?.type, 120), drainage: str(g?.pot?.drainage, 160) },
    mix: (Array.isArray(g?.mix) ? g.mix : [])
      .slice(0, 4)
      .map((m: any) => ({ part: str(m?.part, 60), percent: Math.max(0, Math.min(100, Math.round(Number(m?.percent) || 0))), why: str(m?.why, 140) }))
      .filter((m: any) => m.part && m.percent > 0),
    tools: list(g?.tools, 6),
    steps,
    aftercare: list(g?.aftercare, 4),
    avoid: list(g?.avoid, 3),
  };
  await drawSteps(out.plant, steps);
  return out;
}

// One Runware request, one imageInference task per step, all in the same booklet style. Failures leave image_url null.
async function drawSteps(plant: string, steps: { n: number; picture: string; title: string; image_url: string | null }[]) {
  const key = process.env.RUNWARE_API_KEY;
  if (!key) return;
  const tasks = steps.map((s) => ({
    taskType: "imageInference",
    taskUUID: crypto.randomUUID(),
    // Google Imagen 4 via Runware: by far the best at drawing the actual step (tested against FLUX Schnell/Dev, FLUX 1.1 Pro,
    // Ideogram); ~5 s per picture, all steps in parallel.
    model: process.env.RUNWARE_REPOT_MODEL ?? "google:4@1",
    // FLUX Schnell ignores negativePrompt (guidance-distilled, per Runware's docs), so keep every word that invites
    // lettering ("manual", "booklet", "step", a caption-like sentence) out of the prompt instead.
    positivePrompt:
      `Wordless flat vector icon-style illustration, single scene, isometric view, simple bold toy-like shapes, thick dark outlines, ` +
      `plain white background, soft pink and green colors, a pair of simple cartoon hands. ` +
      `${s.picture || s.title}, with a small ${plant} plant. Clean blank background, unlabeled objects.`,
    width: 1024,
    height: 1024,
    numberResults: 1,
    outputType: "URL",
    outputFormat: "JPG",
  }));
  try {
    const res = await fetch("https://api.runware.ai/v1", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(tasks),
      signal: AbortSignal.timeout(40_000),
    });
    const json: any = await res.json().catch(() => ({}));
    for (const d of Array.isArray(json?.data) ? json.data : []) {
      const i = tasks.findIndex((t) => t.taskUUID === d?.taskUUID);
      if (i >= 0 && d?.imageURL) steps[i].image_url = String(d.imageURL);
    }
    if (!res.ok) console.error("runware repot:", json?.errors?.[0]?.message ?? res.status);
  } catch (e) {
    console.error("runware repot:", e instanceof Error ? e.message : e);
  }
}

// ?demo=1: a seeded basil guide (no pictures; the app draws its own step art).
export const demoRepot = {
  plant: "Basil",
  when_to_repot: "When roots poke out of the drainage holes or water runs straight through; spring or early summer is best, and wait until it's recovered if it's sick.",
  pot: { size: "1–2 inches (3–5 cm) wider than the current pot", type: "Terracotta or plastic", drainage: "At least one drainage hole; empty the saucer after watering" },
  mix: [
    { part: "Potting mix", percent: 60, why: "Holds nutrients and some moisture" },
    { part: "Compost", percent: 20, why: "Feeds fast leafy growth" },
    { part: "Perlite", percent: 20, why: "Keeps it light so roots don't rot" },
  ],
  tools: ["New pot with a drainage hole", "Potting mix, compost and perlite", "Trowel or spoon", "Watering can", "Newspaper to work on"],
  steps: [
    { n: 1, title: "Mix the soil", text: "Stir 3 scoops potting mix, 1 scoop compost and 1 scoop perlite in a bowl until even.", picture: "a bowl with three piles of soil being stirred together with a trowel", image_url: null },
    { n: 2, title: "Prepare the new pot", text: "Add a 1-inch layer of the mix to the bottom of the new pot. Don't block the hole.", picture: "an empty pot with a thin layer of soil at the bottom", image_url: null },
    { n: 3, title: "Water, then slide out", text: "Water the old pot an hour before. Tip it sideways and ease the plant out by the base.", picture: "a pot tipped sideways with the plant and root ball sliding out", image_url: null },
    { n: 4, title: "Loosen the roots", text: "Gently tease circling roots apart with your fingers. Snip any black, mushy ones.", picture: "a root ball with roots being loosened, one dark root being snipped", image_url: null },
    { n: 5, title: "Set the depth", text: "Place the plant so the top of the root ball sits 1 inch below the pot rim.", picture: "the plant standing in the new pot, a line showing the gap below the rim", image_url: null },
    { n: 6, title: "Fill and firm", text: "Fill around the sides with mix and press lightly. Don't bury the stems deeper.", picture: "soil being added around the plant and pressed down gently", image_url: null },
    { n: 7, title: "Water it in", text: "Water slowly until it drains out the bottom, then empty the saucer.", picture: "a watering can watering the repotted plant, water dripping from the hole", image_url: null },
  ],
  aftercare: ["Keep it out of harsh direct sun for 3–4 days", "Water again only when the top inch is dry", "Wait 4 weeks before fertilizing"],
  avoid: ["A pot much bigger than the roots: the extra soil stays wet and rots them"],
};
