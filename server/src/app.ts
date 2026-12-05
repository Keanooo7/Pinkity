// HTTP handlers for CONTRACT.md: zone.lookup@1, spot.scan@1, plant.diagnose@3. Also serves the web/ fallback client.
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chatJSON, HttpError } from "./llm.ts";
import { compassName, directSunHours } from "./sun.ts";
import { demoDiagnosis, demoPreview, demoSources, demoSpot, demoZone } from "./fixtures.ts";
import { previewHealthy } from "./runware.ts";
import { demoRepot, repotGuide } from "./repot.ts";
import { sources, speak } from "./extras.ts";

const KINDS = ["windowsill", "balcony", "backyard", "indoor"] as const;
const SUN = ["full", "partial", "shade"] as const;
const STATUSES = ["in_the_pink", "needs_care", "critical"] as const;
const LEVELS = ["high", "medium", "low"] as const;
const MAX_BODY = 8 * 1024 * 1024; // a 4 MB JPEG is ~5.4 MB as base64

export async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "GET" && !url.pathname.startsWith("/api/")) return serveStatic(url.pathname, res);
  const demo = url.searchParams.get("demo") === "1";
  try {
    const route = `${req.method} ${url.pathname}`;
    let out: unknown;
    if (route === "GET /api/health") out = { ok: true, live: Boolean(process.env.TRUSTEDROUTER_API_KEY) };
    else if (route === "GET /api/zone") out = demo ? demoZone : await zone(url.searchParams.get("zip"));
    else if (route === "POST /api/spot") out = demo ? demoSpot : await scanSpot(await readJSON(req));
    else if (route === "POST /api/diagnose") out = demo ? demoDiagnosis : await diagnose(await readJSON(req));
    else if (route === "POST /api/preview") out = demo ? demoPreview : await previewHealthy(await readJSON(req));
    else if (route === "POST /api/repot") out = demo ? demoRepot : await repotGuide(await readJSON(req));
    else if (route === "GET /api/sources")
      out = demo ? demoSources : await sources(url.searchParams.get("plant") ?? "", url.searchParams.get("q") ?? "");
    else if (route === "POST /api/speak") {
      if (demo) return void res.writeHead(204).end();
      const mp3 = await speak(await readJSON(req));
      return void res.writeHead(200, { "content-type": "audio/mpeg", "content-length": mp3.length }).end(mp3);
    }
    else throw new HttpError(404, `no route ${route}`);
    send(res, 200, out);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    send(res, status, { error: e instanceof Error ? e.message : String(e) });
  }
}

// zone.lookup@1 (coordinates kept internally for the weather lookup)
async function lookupZip(zip: string) {
  const r = await fetch(`https://phzmapi.org/${zip}.json`, { signal: AbortSignal.timeout(6000) });
  if (r.status === 404 || r.status === 403) throw new HttpError(404, `no hardiness zone for zip ${zip}`);
  if (!r.ok) throw new HttpError(502, `zone lookup failed (${r.status})`);
  const d: any = await r.json();
  return { zip, zone: String(d.zone), temperature_range: String(d.temperature_range), lat: d.coordinates?.lat, lon: d.coordinates?.lon };
}

export async function zone(zip: string | null) {
  if (!zip || !/^\d{5}$/.test(zip)) throw new HttpError(400, "zip must be 5 digits");
  const { lat, lon, ...out } = await lookupZip(zip);
  return out;
}

// Today's local weather from Open-Meteo (free, no key). Returns undefined on any failure.
const WMO: Record<number, string> = { 0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "foggy", 48: "foggy", 51: "drizzle", 53: "drizzle", 55: "drizzle", 61: "rain", 63: "rain", 65: "heavy rain", 71: "snow", 73: "snow", 75: "heavy snow", 80: "showers", 81: "showers", 82: "heavy showers", 95: "thunderstorms" };
async function weatherAt(lat: unknown, lon: unknown): Promise<string | undefined> {
  if (!lat || !lon) return undefined;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,weather_code&current=relative_humidity_2m&temperature_unit=fahrenheit&timezone=auto&forecast_days=1`;
    const r = await fetch(u, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return undefined;
    const d: any = await r.json();
    const hi = Math.round(d.daily.temperature_2m_max[0]), lo = Math.round(d.daily.temperature_2m_min[0]);
    const sky = WMO[d.daily.weather_code[0]] ?? "mixed";
    const rh = d.current?.relative_humidity_2m;
    return `Today ${hi}°F / ${lo}°F, ${sky}` + (rh != null ? `, ${rh}% humidity` : "");
  } catch {
    return undefined;
  }
}

// plant.diagnose@2
/** 0-100; falls back to the middle of the status band when the model leaves it out. */
function healthScore(v: unknown, status: unknown) {
  const n = Math.round(Number(v));
  if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
  return status === "in_the_pink" ? 85 : status === "critical" ? 25 : 55;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export async function diagnose(body: any) {
  const plantName = str(body?.plant_name).trim();
  const image = str(body?.image_base64).replace(/^data:[^,]*,/, "");
  const mime = body?.image_mime === "image/png" ? "image/png" : "image/jpeg";
  if (image.length < 100) throw new HttpError(400, "image_base64 is required");
  const question = str(body?.question).trim().slice(0, 300);
  const kind = (KINDS as readonly string[]).includes(body?.spot?.kind) ? body.spot.kind : undefined;
  const sun = (SUN as readonly string[]).includes(body?.spot?.sun) ? body.spot.sun : undefined;
  const spotNotes = str(body?.spot?.notes).trim().slice(0, 400);
  const zip = /^\d{5}$/.test(str(body?.zip)) ? str(body.zip) : undefined;

  // Zone and weather are context only: any failure just leaves them out.
  const place = zip ? await lookupZip(zip).catch(() => undefined) : undefined;
  const weather = place ? await weatherAt(place.lat, place.lon) : undefined;
  const context = { ...(place ? { zone: place.zone } : {}), ...(weather ? { weather } : {}) };

  const situation = [
    kind ? `It lives ${kind === "indoor" ? "indoors" : `on a ${kind}`}` : "",
    sun ? `in ${sun === "full" ? "full sun (6+ h direct)" : sun === "partial" ? "partial sun (2–6 h)" : "shade (indirect light only)"}` : "",
    place ? `in USDA zone ${place.zone}` : "",
    weather ? `Local weather: ${weather}` : "",
    spotNotes ? `From a photo of its surroundings: ${spotNotes}` : "",
  ].filter(Boolean).join(", ");

  const system =
    "You are a practical plant doctor for home growers. Use the photo, the owner's question and the growing context. " +
    "Reply with JSON only, exactly: " +
    '{"plant":"","status":"in_the_pink|needs_care|critical","summary":"","checks":[{"cause":"","confidence":"high|medium|low","signs_seen":"","how_to_check":""}],' +
    '"do_today":[""],"see_expert_if":"","marks":[{"x":0.0,"y":0.0,"label":""}],"plan":[{"day":1,"step":""}],"recheck_in_days":7,"health_score":0,"confidence":0.0}. ' +
    "Rank 1–4 likely causes by what is visible in the photo combined with the context: a plant in full sun on a hot day points to heat " +
    "stress before disease; an indoor shade plant points to low light before nutrients. For each cause give one concrete check the " +
    "owner can do in under a minute. do_today: at most 3 items, each a plain action of at most 8 words, no explanation " +
    "(e.g. \"Skip watering until the topsoil is dry\"). status in_the_pink means healthy. summary is ONE plain sentence of at " +
    "most 15 words that answers the owner's question directly. If the photo is unclear or not a plant, say so in the summary, " +
    "and use low confidence. Never claim certainty you don't have. Don't " +
    "recommend pesticides as a first step. confidence is 0–1 overall. marks: 0–3 points on the photo where you see the trouble " +
    "(a yellow leaf, a spot, pests): x and y are the centre as fractions of the image width and height (0,0 = top left), label is " +
    "2–4 words. Only mark what is clearly visible; use [] for a healthy plant. " +
    "plan: a 2–5 step recovery timeline over the next 2–3 weeks, each step one short sentence for a specific day (day 1 = today). " +
    "Time it to the cause: for pests follow the egg cycle (e.g. day 1 treat, day 5–7 second treatment for hatchlings, day 14 check " +
    "and end isolation); for watering problems, when to water again and when new growth should look right. recheck_in_days: when to " +
    "take a new photo to see if it's working (2–14). A healthy plant gets a short maintenance plan. " +
    "health_score: an integer 0–100 for how healthy the plant looks right now, judged from the photo: 90–100 thriving, " +
    "70–89 healthy with minor issues, 40–69 needs care (clear symptoms on part of the plant), 15–39 critical (most of it affected), " +
    "0–14 dying. Be consistent so the owner can track it over repeated checkups.";
  const prompt =
    (plantName
      ? `The owner says this is their ${plantName}.`
      : "The owner doesn't know what plant this is: identify it from the photo (common name) and put it in `plant`.") +
    (question ? ` Their question: "${question}".` : "") +
    (situation ? ` ${situation}.` : "");
  const raw = await chatJSON(process.env.DIAGNOSE_MODEL ?? "openai/gpt-5.4-mini", system, [
    { type: "text", text: prompt },
    { type: "image_url", image_url: { url: `data:${mime};base64,${image}` } },
  ], 1900);

  const checks = arr(raw.checks)
    .filter((c: any) => c?.cause)
    .slice(0, 4)
    .map((c: any) => ({
      cause: str(c.cause),
      confidence: (LEVELS as readonly string[]).includes(c.confidence) ? c.confidence : "medium",
      how_to_check: str(c.how_to_check),
    }));
  const doToday = arr(raw.do_today).map(str).filter(Boolean).slice(0, 3);
  const confidence = Number(raw.confidence);
  return {
    plant: str(raw.plant) || plantName || "Unknown plant",
    status: (STATUSES as readonly string[]).includes(raw.status) ? raw.status : "needs_care",
    summary: str(raw.summary),
    // @1 fields, derived so older clients keep working.
    causes: checks.map((c) => c.cause),
    fixes: doToday,
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.5,
    checks,
    do_today: doToday,
    see_expert_if: str(raw.see_expert_if),
    marks: arr(raw.marks)
      .filter((m: any) => Number.isFinite(Number(m?.x)) && Number.isFinite(Number(m?.y)))
      .slice(0, 3)
      .map((m: any) => ({ x: clamp01(Number(m.x)), y: clamp01(Number(m.y)), label: str(m.label).slice(0, 40) })),
    plan: arr(raw.plan)
      .map((p: any) => ({ day: Math.round(Number(p?.day)), step: str(p?.step).slice(0, 160) }))
      .filter((p) => Number.isFinite(p.day) && p.day >= 1 && p.day <= 60 && p.step)
      .sort((a, b) => a.day - b.day)
      .slice(0, 5),
    health_score: healthScore(raw.health_score, raw.status),
    recheck_in_days: Math.min(14, Math.max(2, Math.round(Number(raw.recheck_in_days)) || 7)),
    context,
  };
}

// spot.scan@1: a photo of where the plant lives (+ optional compass heading, tilt and zip) → spot kind, sun level, hazards.
export async function scanSpot(body: any) {
  const image = str(body?.image_base64).replace(/^data:[^,]*,/, "");
  const mime = body?.image_mime === "image/png" ? "image/png" : "image/jpeg";
  if (image.length < 100) throw new HttpError(400, "image_base64 is required");
  const heading = Number.isFinite(Number(body?.heading)) && body?.heading !== null && body?.heading !== "" ? ((Number(body.heading) % 360) + 360) % 360 : undefined;
  const pitch = Number.isFinite(Number(body?.pitch)) && body?.pitch !== null && body?.pitch !== "" ? Math.max(-90, Math.min(90, Number(body.pitch))) : undefined;
  const zip = /^\d{5}$/.test(str(body?.zip)) ? str(body.zip) : undefined;

  // Sun path for the direction the camera faced, at this zip's latitude, today.
  const place = zip ? await lookupZip(zip).catch(() => undefined) : undefined;
  const lat = Number(place?.lat ?? 37.5); // no zip: assume the Bay Area rather than skip the estimate
  const sun = heading === undefined ? undefined : directSunHours(lat, heading);
  const facing = heading === undefined ? null : { heading: Math.round(heading), compass: compassName(heading) };

  const geometry = [
    facing ? `The camera was pointing ${facing.compass} (${facing.heading}° from north), toward where the light comes from.` : "",
    pitch !== undefined ? `It was tilted ${Math.abs(Math.round(pitch))}° ${pitch >= 0 ? "up" : "down"} from level.` : "",
    sun ? `Sun-path model for that direction at latitude ${lat.toFixed(1)} today: about ${sun.hours} h of direct sun (${sun.window ?? "none"}), sun peaks at ${sun.peak_altitude}° high. Reduce this for anything you see blocking it (buildings, trees, overhangs, frosted glass, depth into the room).` : "",
  ].filter(Boolean).join(" ");

  const system =
    "You assess where a houseplant or garden plant lives from a photo of its surroundings. Reply with JSON only, exactly: " +
    '{"kind":"windowsill|balcony|backyard|indoor","sun":"full|partial|shade","direct_sun_hours":0,"light_summary":"","hazards":[""],"notes":"","confidence":0.0}. ' +
    "sun: full = 6+ h direct sun, partial = about 2–6 h, shade = indirect light only. Judge from windows, their size, " +
    "shadows, sky, walls, overhangs and indoor depth, and use the sun-path model if given. direct_sun_hours is your final " +
    "estimate after obstructions. light_summary is one short sentence a gardener would say (mention the direction if known). " +
    "hazards: 0–3 concrete risks you can actually see (a heater or vent nearby, cold glass, a draughty door, no drainage, a " +
    "dark corner, harsh afternoon sun, reflected heat off walls). notes: one sentence that combines light and hazards, " +
    "written as context for a plant doctor. If the photo doesn't show a place, say so in light_summary and use low confidence.";
  const raw = await chatJSON(process.env.DIAGNOSE_MODEL ?? "openai/gpt-5.4-mini", system, [
    { type: "text", text: `Where does the plant live, and how much light does it get? ${geometry}`.trim() },
    { type: "image_url", image_url: { url: `data:${mime};base64,${image}` } },
  ], 900);
  const confidence = Number(raw.confidence);
  const hours = Number(raw.direct_sun_hours);
  return {
    kind: (KINDS as readonly string[]).includes(raw.kind) ? raw.kind : "indoor",
    sun: (SUN as readonly string[]).includes(raw.sun) ? raw.sun : "partial",
    direct_sun_hours: Number.isFinite(hours) ? Math.max(0, Math.min(14, Math.round(hours * 2) / 2)) : null,
    light_summary: str(raw.light_summary),
    hazards: arr(raw.hazards).map(str).filter(Boolean).slice(0, 3),
    notes: str(raw.notes),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.5,
    facing,
    sun_path: sun ? { hours: sun.hours, window: sun.window, peak_altitude: sun.peak_altitude } : null,
  };
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

async function readJSON(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "request body over 8 MB; resize the photo to about 1024 px");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "body must be JSON");
  }
}

// The phone web client in ../web, served from / so an iPhone only needs this server's URL.
const WEB_ROOT = new URL("../../web/", import.meta.url).pathname;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };

async function serveStatic(pathname: string, res: ServerResponse) {
  const rel = normalize(decodeURIComponent(pathname === "/" ? "/index.html" : pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(WEB_ROOT, rel);
  if (!file.startsWith(WEB_ROOT)) return send(res, 403, { error: "forbidden" });
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" }).end(body);
  } catch {
    send(res, 404, { error: `no file ${pathname}` });
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
}
