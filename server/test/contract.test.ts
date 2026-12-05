// Contract tests for CONTRACT.md facts. Offline: they use ?demo=1 and input validation, so no key or network needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { handle } from "../src/app.ts";

let server: Server;
let base = "";
before(async () => {
  server = createServer(handle);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
after(() => server.close());

const post = (path: string, body: unknown) =>
  fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("zone.lookup@1 demo shape", async () => {
  const r = await fetch(`${base}/api/zone?zip=94401&demo=1`);
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.deepEqual(Object.keys(d).sort(), ["temperature_range", "zip", "zone"]);
  assert.equal(d.zone, "10a");
});

test("zone.lookup@1 rejects a bad zip", async () => {
  const r = await fetch(`${base}/api/zone?zip=abc`);
  assert.equal(r.status, 400);
  assert.ok((await r.json()).error);
});

test("plant.diagnose@6 demo shape", async () => {
  const r = await post("/api/diagnose?demo=1", {});
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.ok(["in_the_pink", "needs_care", "critical"].includes(d.status));
  assert.equal(typeof d.summary, "string");
  assert.ok(Array.isArray(d.causes) && Array.isArray(d.fixes));
  assert.ok(d.confidence >= 0 && d.confidence <= 1);
  assert.ok(d.checks.length >= 1);
  for (const c of d.checks) {
    assert.ok(c.cause && c.how_to_check);
    assert.ok(["high", "medium", "low"].includes(c.confidence));
  }
  assert.ok(Array.isArray(d.do_today) && d.do_today.length >= 1);
  assert.equal(typeof d.see_expert_if, "string");
  assert.ok(Array.isArray(d.marks) && d.marks.length <= 3);
  assert.ok(Array.isArray(d.plan) && d.plan.length <= 5);
  for (const p of d.plan) assert.ok(Number.isInteger(p.day) && p.day >= 1 && typeof p.step === "string");
  assert.ok(Number.isInteger(d.health_score) && d.health_score >= 0 && d.health_score <= 100);
  assert.ok(d.recheck_in_days >= 2 && d.recheck_in_days <= 14);
  for (const m of d.marks) assert.ok(m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1 && typeof m.label === "string");
  assert.equal(typeof d.context, "object");
});

test("garden.plan is gone", async () => {
  assert.equal((await post("/api/plan?demo=1", {})).status, 404);
});

test("spot.scan@1 demo shape", async () => {
  const r = await post("/api/spot?demo=1", {});
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.ok(["windowsill", "balcony", "backyard", "indoor"].includes(d.kind));
  assert.ok(["full", "partial", "shade"].includes(d.sun));
  assert.equal(typeof d.light_summary, "string");
  assert.ok(Array.isArray(d.hazards));
  assert.equal(typeof d.notes, "string");
  assert.ok(d.confidence >= 0 && d.confidence <= 1);
  assert.ok("facing" in d && "sun_path" in d && "direct_sun_hours" in d);
});

test("spot.scan@1 sun path: south beats north in December", async () => {
  const { directSunHours } = await import("../src/sun.ts");
  const dec = new Date("2026-12-04T12:00:00Z");
  assert.ok(directSunHours(37.6, 180, dec).hours > directSunHours(37.6, 0, dec).hours);
});

test("spot.scan@1 requires a photo", async () => {
  assert.equal((await post("/api/spot", {})).status, 400);
});

test("plant.diagnose@6 requires a photo", async () => {
  const r = await post("/api/diagnose", { plant_name: "Basil" });
  assert.equal(r.status, 400);
});

test("web client is served at /", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.equal((await fetch(`${base}/../server/.env`)).status === 200, false);
});

test("plant.preview@1 demo shape", async () => {
  const d: any = await (await post("/api/preview?demo=1", {})).json();
  assert.equal(typeof d.image_url, "string");
  assert.ok(d.width > 0 && d.height > 0);
});

test("plant.preview@1 size snaps to multiples of 64", async () => {
  const { sizeFor } = await import("../src/runware.ts");
  for (const a of [0.75, 1, 1.333, 3, NaN]) {
    const { width, height } = sizeFor(a);
    assert.equal(width % 64, 0);
    assert.equal(height % 64, 0);
  }
});

test("voice.speak@1 demo gives 204 or audio", async () => {
  const r = await post("/api/speak?demo=1", { plant: "Basil", status: "needs_care", text: "Hi, I'm your basil." });
  assert.ok(r.status === 204 || (r.status === 200 && r.headers.get("content-type") === "audio/mpeg"));
});

test("care.sources@1 demo shape", async () => {
  const d: any = await (await fetch(`${base}/api/sources?plant=Basil&q=yellow&demo=1`)).json();
  assert.ok(Array.isArray(d.sources) && d.sources.length <= 3);
  for (const s of d.sources) assert.ok(s.title && s.url.startsWith("http") && typeof s.snippet === "string");
});
