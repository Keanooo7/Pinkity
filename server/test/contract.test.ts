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

test("garden.plan@1 demo shape", async () => {
  const r = await post("/api/plan?demo=1", {});
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(typeof d.plan_id, "string");
  assert.equal(typeof d.zone, "string");
  for (const p of d.placements) for (const k of ["x", "y", "plant", "emoji", "why"]) assert.ok(k in p, `placement.${k}`);
  for (const c of d.companions) assert.equal(c.plants.length, 2);
  for (const a of d.avoid) assert.ok(a.plant && a.why);
  assert.ok(d.pink_pick.plant && d.pink_pick.why);
});

test("garden.plan@1 rejects a cell outside the grid", async () => {
  const r = await post("/api/plan", { zip: "94401", space: { kind: "balcony", cols: 2, rows: 2, cells: [{ x: 5, y: 0, sun: "full" }] } });
  assert.equal(r.status, 400);
});

test("plant.diagnose@1 demo shape", async () => {
  const r = await post("/api/diagnose?demo=1", {});
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.ok(["in_the_pink", "needs_care", "critical"].includes(d.status));
  assert.equal(typeof d.summary, "string");
  assert.ok(Array.isArray(d.causes) && Array.isArray(d.fixes));
  assert.ok(d.confidence >= 0 && d.confidence <= 1);
});

test("plant.diagnose@1 requires a photo", async () => {
  const r = await post("/api/diagnose", { plant_name: "Basil" });
  assert.equal(r.status, 400);
});

test("web client is served at /", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.equal((await fetch(`${base}/../server/.env`)).status === 200, false);
});
