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

test("plant.diagnose@2 demo shape", async () => {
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
  assert.equal(typeof d.context, "object");
});

test("garden.plan is gone", async () => {
  assert.equal((await post("/api/plan?demo=1", {})).status, 404);
});

test("plant.diagnose@2 requires a photo", async () => {
  const r = await post("/api/diagnose", { plant_name: "Basil" });
  assert.equal(r.status, 400);
});

test("web client is served at /", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.equal((await fetch(`${base}/../server/.env`)).status === 200, false);
});
