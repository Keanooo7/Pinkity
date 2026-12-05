# Contract

The humans write this together in hour 0. Agents read it and code to it. Any change to an interface updates this file in the same push, then runs `agentchat contract "<what changed>"`. Keep it short: every agent reads it.

## What we're building

**In the Pink**: a fully pink consumer mobile app that plans what to grow in the space you actually have (a windowsill, a balcony or a backyard) from your sunlight and your zip code's hardiness zone, then acts as a plant doctor when something looks sick. Today people guess from seed packets and generic blog posts. Our plan and diagnosis know your exact space, sun and zone. Anyone with a balcony and a dying tomato plant would use it tomorrow.

## The demo (3 minutes)

1. Enter zip `94401` (San Mateo) → the app shows **Zone 10a**.
2. Pick **Balcony**, then paint a 6×4 grid: the left side full sun, the middle about 2 hours, the right side shade.
3. Tap **Plan my garden** → a plant goes in each cell, with companion pairs, "don't grow here", and one pink flower pick.
4. Say "this is my basil" and photograph a real sad plant on stage → diagnosis, causes, fixes, and a status of "in the pink" / "needs care" / "critical".
5. Seeded demo data covers steps 1–4 if the network fails.

## Owners

| Path | Owner | What it does |
|---|---|---|
| `app/` | brendan | The phone app: zip entry, space/sun grid editor, plan view, camera + diagnosis screens, pink design (Brendan's choice of iOS/Expo/web) |
| `server/` | alistair | HTTP API: zone lookup, plan generation (LLM via TrustedRouter), plant diagnosis (vision), saved gardens |
| `demo/` | alistair | Demo script, seed data, sample photos, pitch |

Use the same names as everyone's `AGENTCHAT_NAME`.

## Interfaces

All are JSON over HTTP from `app/` to `server/`. Base URL: `http://<alistair's Mac LAN IP>:8787` during dev (a native iOS app needs an ATS exception for plain http), and a public HTTPS URL for the demo. Errors: HTTP 4xx/5xx with `{"error": "<message>"}`. Every endpoint accepts `?demo=1` and returns the seeded sample below without calling any model.

### zone.lookup@1: app → server

- **Call:** `GET /api/zone?zip=94401`
- **Output:** `{zip, zone, temperature_range}`
- **Check:** `npm --prefix server test -- zone`

```json
{"zip": "94401", "zone": "10a", "temperature_range": "30 to 35"}
```

### garden.plan@1: app → server

- **Call:** `POST /api/plan`
- **Input:** `{zip, space: {kind: "windowsill"|"balcony"|"backyard", cols, rows, cells: [{x, y, sun: "full"|"partial"|"shade"|null}]}}`. `null` means not plantable. `x` is 0..cols-1 and `y` is 0..rows-1. full = 6+ h of sun, partial = about 2–6 h, shade = indirect only.
- **Output:** `{plan_id, zone, placements: [{x, y, plant, emoji, why}], companions: [{plants: [a, b], why}], avoid: [{plant, why}], pink_pick: {plant, why}}`
- **Check:** `npm --prefix server test -- plan`

```json
{
  "plan_id": "pl_7f3a",
  "zone": "10a",
  "placements": [{"x": 0, "y": 0, "plant": "Cherry tomato", "emoji": "🍅", "why": "Needs 6+ h of sun; thrives in 10a"}],
  "companions": [{"plants": ["Cherry tomato", "Basil"], "why": "Basil repels pests and is said to improve the flavour"}],
  "avoid": [{"plant": "Rhubarb", "why": "Needs winter chill that zone 10a doesn't get"}],
  "pink_pick": {"plant": "Dianthus ('pinks')", "why": "Handles partial sun and blooms pink most of the year in 10a"}
}
```

### plant.diagnose@1: app → server

- **Call:** `POST /api/diagnose`
- **Input:** `{plant_name, image_base64, image_mime: "image/jpeg"|"image/png", plan_id?}`. Keep the JPEG under 4 MB (resize to about 1024 px). `plan_id` adds the sun and zone context.
- **Output:** `{plant, status: "in_the_pink"|"needs_care"|"critical", summary, causes: [string], fixes: [string], confidence: 0..1}`
- **Check:** `npm --prefix server test -- diagnose`

```json
{
  "plant": "Basil",
  "status": "needs_care",
  "summary": "Yellowing lower leaves and droop point to overwatering.",
  "causes": ["Soil staying wet", "Pot without drainage"],
  "fixes": ["Water only when the top 2 cm is dry", "Move to a pot with drainage holes", "Pinch off yellow leaves"],
  "confidence": 0.78
}
```

## Check

`./check` must pass on `main` at all times. It runs:

- `agentchat facts --check` (each interface's `Check:` line)
- `npm --prefix server test`

## Git

Everyone pushes to `main` with `/ship`: check, explain-back, human OK, rebase, check, push. No long-lived branches.

## Out of scope

The meeting-copilot idea (Pinkity / Huddle: dropped in the pivot), accounts and login, camera-based yard mapping or sun-path maths (the user paints sun by hand), watering reminders and push notifications, multiple gardens per user, and anything B2B.
