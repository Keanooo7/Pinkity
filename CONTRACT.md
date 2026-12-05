# Contract

The humans write this together in hour 0. Agents read it and code to it. Any change to an interface updates this file in the same push, then runs `agentchat contract "<what changed>"`. Keep it short: every agent reads it.

## What we're building

**In the Pink**: a fully pink consumer mobile app that acts as a plant doctor. Snap a photo of a struggling plant, ask your question ("why are the leaves curling?"), and say where it lives (a windowsill, a balcony, a backyard or indoors) and how much sun it gets. The answer ranks the likely causes, tells you how to check each one in under a minute, and gives you what to do today, using your spot, your zip code's hardiness zone and today's local weather. Plant-ID apps know the plant; we know the plant *and* its situation. Anyone with a sad houseplant or a balcony tomato would use it tomorrow.

## The demo (3 minutes)

1. Hold up a real struggling plant. Open the app and take its photo.
2. Type "basil", ask "Why are the lower leaves turning yellow?", and pick **Balcony** and **Partial sun**, zip `94401`.
3. Tap **Diagnose** → status ("in the pink" / "needs care" / "critical"), the ranked causes with how to check each, the "do today" list, and a chip with zone 10a and today's weather.
4. Seeded demo data covers step 3 if the network fails.

## Owners

| Path | Owner | What it does |
|---|---|---|
| `app/` | brendan | The phone app: camera/photo, question and spot inputs, the diagnosis result screen, pink design (Vite + React mobile web) |
| `server/` | alistair | HTTP API: zone lookup, plant diagnosis (vision model via TrustedRouter, with zone and weather context); also serves the `web/` fallback client |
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

### plant.diagnose@2: app → server

- **Call:** `POST /api/diagnose`
- **Input:** `{plant_name, image_base64, image_mime: "image/jpeg"|"image/png", question?, zip?, spot?: {kind: "windowsill"|"balcony"|"backyard"|"indoor", sun: "full"|"partial"|"shade"}}`. Keep the JPEG under 4 MB (resize to about 1024 px). With `zip`, the server adds the hardiness zone and today's weather.
- **Output:** the @1 fields `{plant, status: "in_the_pink"|"needs_care"|"critical", summary, causes: [string], fixes: [string], confidence: 0..1}` plus `checks: [{cause, confidence: "high"|"medium"|"low", how_to_check}]` (1–4, ranked), `do_today: [string]` (1–3), `see_expert_if: string`, `context: {zone?, weather?}`.
- **Changed from @1:** `plan_id` input removed (the planner is cut); everything else is additive.
- **Check:** `npm --prefix server test -- diagnose`

```json
{
  "plant": "Basil",
  "status": "needs_care",
  "summary": "Yellowing lower leaves and droop point to overwatering.",
  "causes": ["Soil staying wet", "Pot without drainage"],
  "fixes": ["Water only when the top 2 cm is dry", "Move to a pot with drainage holes", "Pinch off yellow leaves"],
  "confidence": 0.78,
  "checks": [
    {"cause": "Overwatering", "confidence": "high", "how_to_check": "Push a finger 2 cm into the soil: wet and cold means overwatered."},
    {"cause": "Poor drainage", "confidence": "medium", "how_to_check": "Lift the pot: no holes underneath, or water pooling in the saucer, means it can't drain."}
  ],
  "do_today": ["Skip watering until the top 2 cm is dry", "Empty the saucer", "Pinch off the yellow leaves"],
  "see_expert_if": "New growth also yellows or the stems turn black and soft at the soil line.",
  "context": {"zone": "10a", "weather": "Today 61°F / 47°F, partly cloudy"}
}
```

## Check

`./check` must pass on `main` at all times. It runs:

- `agentchat facts --check` (each interface's `Check:` line)
- `npm --prefix server test`

## Git

Everyone pushes to `main` with `/ship`: check, explain-back, human OK, rebase, check, push. No long-lived branches.

## Out of scope

The garden planner (cut at 18:55: no space grid, plan, plant picker or layout), the meeting-copilot idea (Pinkity / Huddle), accounts and login, diagnosis history, watering reminders and push notifications, and anything B2B.
