// HTTP handlers for CONTRACT.md: zone.lookup@1, garden.plan@1, plant.diagnose@1.
import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chatJSON, HttpError } from "./llm.ts";
import { demoDiagnosis, demoPlan, demoZone } from "./fixtures.ts";

const SUN = ["full", "partial", "shade"] as const;
const KINDS = ["windowsill", "balcony", "backyard"] as const;
const STATUSES = ["in_the_pink", "needs_care", "critical"] as const;
const MAX_CELLS = 64;
const MAX_BODY = 8 * 1024 * 1024; // a 4 MB JPEG is ~5.4 MB as base64

type Cell = { x: number; y: number; sun: (typeof SUN)[number] | null };
type Space = { kind: (typeof KINDS)[number]; cols: number; rows: number; cells: Cell[] };
type Plan = typeof demoPlan;

// Plans kept in memory so /api/diagnose can use the garden's sun and zone. Lost on restart, which is fine for a demo.
const plans = new Map<string, { plan: Plan; space: Space }>([["pl_demo", { plan: demoPlan, space: demoSpace() }]]);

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
    else if (route === "POST /api/plan") out = demo ? demoPlan : await plan(await readJSON(req));
    else if (route === "POST /api/diagnose") out = demo ? demoDiagnosis : await diagnose(await readJSON(req));
    else throw new HttpError(404, `no route ${route}`);
    send(res, 200, out);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    send(res, status, { error: e instanceof Error ? e.message : String(e) });
  }
}

// zone.lookup@1
export async function zone(zip: string | null) {
  if (!zip || !/^\d{5}$/.test(zip)) throw new HttpError(400, "zip must be 5 digits");
  const r = await fetch(`https://phzmapi.org/${zip}.json`, { signal: AbortSignal.timeout(8000) });
  if (r.status === 404 || r.status === 403) throw new HttpError(404, `no hardiness zone for zip ${zip}`);
  if (!r.ok) throw new HttpError(502, `zone lookup failed (${r.status})`);
  const d: any = await r.json();
  return { zip, zone: String(d.zone), temperature_range: String(d.temperature_range) };
}

// garden.plan@1
export async function plan(body: any) {
  const space = parseSpace(body?.space);
  const { zone: z } = await zone(String(body?.zip ?? ""));
  const plantable = space.cells.filter((c) => c.sun);
  if (plantable.length === 0) throw new HttpError(400, "paint at least one cell with sun");

  const system =
    "You are an expert home gardener planning a small garden. Reply with JSON only, exactly this shape: " +
    '{"placements":[{"x":0,"y":0,"plant":"","emoji":"","why":""}],"companions":[{"plants":["",""],"why":""}],' +
    '"avoid":[{"plant":"","why":""}],"pink_pick":{"plant":"","why":""}}. ' +
    "One placement per plantable cell, using that cell's exact x and y. Pick plants that suit the cell's sun " +
    "(full = 6+ h, partial = about 2–6 h, shade = indirect only), the USDA zone, the current month and the space " +
    "(container-friendly for windowsills and balconies). Put companions next to each other. Repeats are fine. " +
    "Plant names in Title Case. Each placement's `why` (under 12 words) must fit that cell's sun level, zone and month. " +
    "companions: 2–4 pairs where BOTH plants appear in your placements and sit in adjacent cells. " +
    "avoid: 2–4 plants a gardener here might be tempted by but that genuinely fail in this zone, this sun or this space " +
    "(for example, need a winter chill this zone lacks, or are too big for a container). Never list a plant that does well " +
    "here this season; check before you list it. pink_pick: one pink-flowering plant that suits this space, zone and season.";
  const user = JSON.stringify({
    zone: z,
    month: new Date().toLocaleString("en-US", { month: "long" }),
    space: { kind: space.kind, cols: space.cols, rows: space.rows },
    plantable_cells: plantable.map(({ x, y, sun }) => ({ x, y, sun })),
  });
  const raw = await chatJSON(process.env.PLAN_MODEL ?? "google/gemini-3.5-flash-lite", system, user, 3000);

  // Hold the model to the contract: exactly one placement per plantable cell.
  const byCell = new Map<string, any>();
  for (const p of arr(raw.placements)) byCell.set(`${p?.x},${p?.y}`, p);
  const placements = plantable.map(({ x, y, sun }) => {
    const p = byCell.get(`${x},${y}`);
    return p?.plant
      ? { x, y, plant: str(p.plant), emoji: str(p.emoji) || "🌱", why: str(p.why) }
      : { x, y, ...fallbackFor(sun!) };
  });
  const placed = new Set(placements.map((p) => p.plant.toLowerCase()));
  const result: Plan = {
    plan_id: `pl_${randomBytes(3).toString("hex")}`,
    zone: z,
    placements,
    companions: arr(raw.companions)
      // Drop pairs naming a plant that isn't in this garden.
      .filter((c: any) => Array.isArray(c?.plants) && c.plants.length >= 2 && c.plants.slice(0, 2).every((p: unknown) => placed.has(str(p).toLowerCase())))
      .map((c: any) => ({ plants: c.plants.slice(0, 2).map(str), why: str(c.why) })),
    avoid: arr(raw.avoid).filter((a: any) => a?.plant).map((a: any) => ({ plant: str(a.plant), why: str(a.why) })),
    pink_pick: raw.pink_pick?.plant
      ? { plant: str(raw.pink_pick.plant), why: str(raw.pink_pick.why) }
      : demoPlan.pink_pick,
  };
  plans.set(result.plan_id, { plan: result, space });
  return result;
}

// plant.diagnose@1
export async function diagnose(body: any) {
  const plantName = str(body?.plant_name).trim();
  const image = str(body?.image_base64).replace(/^data:[^,]*,/, "");
  const mime = body?.image_mime === "image/png" ? "image/png" : "image/jpeg";
  if (!plantName) throw new HttpError(400, "plant_name is required");
  if (image.length < 100) throw new HttpError(400, "image_base64 is required");

  const saved = body?.plan_id ? plans.get(String(body.plan_id)) : undefined;
  let context = "No garden plan is saved for this plant.";
  if (saved) {
    const spot = saved.plan.placements.find((p) => p.plant.toLowerCase() === plantName.toLowerCase());
    const sun = spot ? saved.space.cells.find((c) => c.x === spot.x && c.y === spot.y)?.sun : undefined;
    context = `It grows on a ${saved.space.kind} in USDA zone ${saved.plan.zone}` + (sun ? `, in a ${sun}-sun spot.` : ".");
  }

  const system =
    "You are a friendly plant doctor. Look at the photo and diagnose the plant's health. Reply with JSON only, " +
    'exactly: {"plant":"","status":"in_the_pink|needs_care|critical","summary":"","causes":[""],"fixes":[""],"confidence":0.0}. ' +
    "status in_the_pink means healthy. summary is one sentence. 1–3 causes, 2–4 concrete fixes. confidence is 0–1 and " +
    "low if the photo is unclear or doesn't show a plant.";
  const raw = await chatJSON(process.env.DIAGNOSE_MODEL ?? "openai/gpt-5.4-mini", system, [
    { type: "text", text: `The owner says this is their ${plantName}. ${context}` },
    { type: "image_url", image_url: { url: `data:${mime};base64,${image}` } },
  ], 1200);
  const confidence = Number(raw.confidence);
  return {
    plant: str(raw.plant) || plantName,
    status: (STATUSES as readonly string[]).includes(raw.status) ? raw.status : "needs_care",
    summary: str(raw.summary),
    causes: arr(raw.causes).map(str).filter(Boolean),
    fixes: arr(raw.fixes).map(str).filter(Boolean),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0.5,
  };
}

function parseSpace(s: any): Space {
  if (!s || typeof s !== "object") throw new HttpError(400, "space is required");
  if (!(KINDS as readonly string[]).includes(s.kind)) throw new HttpError(400, `space.kind must be one of ${KINDS.join(", ")}`);
  const cols = Number(s.cols), rows = Number(s.rows);
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols * rows > MAX_CELLS)
    throw new HttpError(400, `cols and rows must be positive integers with cols*rows <= ${MAX_CELLS}`);
  if (!Array.isArray(s.cells)) throw new HttpError(400, "space.cells must be an array");
  const cells: Cell[] = s.cells.map((c: any) => {
    const sun = c?.sun ?? null;
    if (!Number.isInteger(c?.x) || !Number.isInteger(c?.y) || c.x < 0 || c.y < 0 || c.x >= cols || c.y >= rows)
      throw new HttpError(400, `cell (${c?.x},${c?.y}) is outside the ${cols}x${rows} grid`);
    if (sun !== null && !(SUN as readonly string[]).includes(sun)) throw new HttpError(400, `sun must be ${SUN.join(", ")} or null`);
    return { x: c.x, y: c.y, sun };
  });
  return { kind: s.kind, cols, rows, cells };
}

function fallbackFor(sun: Cell["sun"]) {
  if (sun === "full") return { plant: "Cherry tomato", emoji: "🍅", why: "A reliable full-sun crop" };
  if (sun === "partial") return { plant: "Lettuce", emoji: "🥬", why: "Happy with a few hours of sun" };
  return { plant: "Mint", emoji: "🌱", why: "Grows well in shade" };
}

function demoSpace(): Space {
  const cells: Cell[] = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) cells.push({ x, y, sun: SUN[Math.floor(x / 2)] });
  return { kind: "balcony", cols: 6, rows: 4, cells };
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
