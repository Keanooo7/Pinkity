# Contract

The humans write this together in hour 0. Agents read it and code to it. Any change to an interface updates this file in the same push, then runs `agentchat contract "<what changed>"`. Keep it short: every agent reads it.

## What we're building

**Pink Thumb**: a fully pink consumer mobile app that acts as a plant doctor. Snap a photo of a struggling plant, ask your question ("why are the leaves curling?"), and say where it lives (a windowsill, a balcony, a backyard or indoors) and how much sun it gets. The answer ranks the likely causes, tells you how to check each one in under a minute, and gives you what to do today, using your spot, your zip code's hardiness zone and today's local weather. Plant-ID apps know the plant; we know the plant *and* its situation. Anyone with a sad houseplant or a balcony tomato would use it tomorrow.

## The demo (3 minutes)

1. Hold up a real struggling plant. Open the app and take its photo.
2. Type "basil", ask "Why are the lower leaves turning yellow?", and pick **Balcony** and **Partial sun**, zip `94401`.
3. Tap **Diagnose** → status ("in the pink" / "needs care" / "critical"), the ranked causes with how to check each, the "do today" list, and a chip with zone 10a and today's weather.
4. Seeded demo data covers step 3 if the network fails.

## Owners

| Path | Owner | What it does |
|---|---|---|
| `app/` | brendan | The phone app: camera/photo, question and spot inputs, the diagnosis result screen, pink design (Vite + React mobile web) |
| `server/` | alistair | HTTP API: zone lookup, spot scan and plant diagnosis (vision model via TrustedRouter, with zone and weather context); also serves the `web/` fallback client |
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

### spot.scan@1: app → server

- **Call:** `POST /api/spot`
- **Input:** `{image_base64, image_mime: "image/jpeg"|"image/png", heading?, pitch?, zip?}`: a photo of *where the plant lives*, taken pointing toward where the light comes from, resized to about 1024 px. `heading` is the compass direction the camera faced (0–359, 0 = north; iOS `webkitCompassHeading`), `pitch` is the tilt in degrees (+ = up). With `heading`, the server models today's sun path at the zip's latitude and estimates direct-sun hours.
- **Output:** `{kind: "windowsill"|"balcony"|"backyard"|"indoor", sun: "full"|"partial"|"shade", direct_sun_hours: number|null, light_summary, hazards: [string] (0–3), notes, confidence: 0..1, facing: {heading, compass}|null, sun_path: {hours, window, peak_altitude}|null}`. The app pre-selects `kind` and `sun`, shows `light_summary` and `hazards`, and passes `notes` to the diagnosis as `spot.notes`.
- **Check:** `npm --prefix server test -- spot`

```json
{
  "kind": "balcony",
  "sun": "partial",
  "direct_sun_hours": 3,
  "light_summary": "An east-facing balcony: bright morning sun, shaded from early afternoon.",
  "hazards": ["Saucer under the pot is holding water", "Glass railing reflects heat at midday"],
  "notes": "East-facing balcony with about 4 h of morning sun; the saucer is holding standing water.",
  "confidence": 0.74,
  "facing": {"heading": 95, "compass": "E"},
  "sun_path": {"hours": 2.5, "window": "8:18am–10:42am solar time", "peak_altitude": 30}
}
```

### plant.diagnose@6: app → server

- **Call:** `POST /api/diagnose`
- **Input:** `{image_base64, image_mime: "image/jpeg"|"image/png", plant_name?, question?, zip?, spot?: {kind: "windowsill"|"balcony"|"backyard"|"indoor", sun: "full"|"partial"|"shade", notes?}}`. Keep the JPEG under 4 MB (resize to about 1024 px). With `zip`, the server adds the hardiness zone and today's weather.
- **Output:** `{plant, status: "in_the_pink"|"needs_care"|"critical", summary, causes: [string], fixes: [string], confidence: 0..1, checks: [{cause, confidence: "high"|"medium"|"low", how_to_check}] (1–4, ranked), do_today: [string] (1–3), see_expert_if, marks: [{x, y, label}] (0–3; x, y are 0..1 fractions of the photo, top left = 0,0), context: {zone?, weather?}}`. @4 added `marks` (additive). @5 added `plan: [{day, step}]` (0–5, day 1 = today, sorted; pests timed to the egg cycle) and `recheck_in_days` (2–14) (additive). @6 added `health_score` (integer 0–100: 90+ thriving, 70–89 minor issues, 40–69 needs care, 15–39 critical, <15 dying) (additive).
- **Changed from @2:** `plant_name` is optional (without it the model identifies the plant and returns its name in `plant`), and `spot.notes` (from spot.scan@1) is new. Both are additive: @2 requests still work unchanged.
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

### voice.speak@1: app → server

- **Call:** `POST /api/speak`. The app calls it when you tap "Hear from your plant" on a result.
- **Input:** `{plant, status, text}`. `text` is what the plant says, written by the app from the result (summary + do_today), at most 600 characters.
- **Output:** `audio/mpeg` bytes. The server calls OpenAI `POST https://api.openai.com/v1/audio/speech` with `{model: "gpt-4o-mini-tts", voice, input: text, instructions: "Speak in the first person as a <plant> that is <status>: warm, a little dramatic, hopeful"}` and `OPENAI_API_KEY`. Errors: `{"error"}` with 4xx/5xx; the app then hides the button. `?demo=1` may return 204 (the app hides the button).
- **Check:** <a server test that posts the sample with ?demo=1 and gets 200 audio/mpeg or 204>

```json
{"plant": "Basil", "status": "needs_care", "text": "Hi, I'm your basil. My lower leaves are yellow because my soil stays wet. Today, please skip watering until the top 2 cm is dry and empty my saucer."}
```

### care.sources@1: app → server

- **Call:** `GET /api/sources?plant=Basil&q=<the question or top cause>`. The app calls it after a result renders and shows the answers as tappable "Sources" chips.
- **Output:** `{sources: [{title, url, snippet}]}`, 0–3 items. The server uses Context.dev `POST https://api.context.dev/v1/web/search` (`{query: "<plant> <q> site:.edu", numResults: 3}`, 5 s timeout, `CONTEXT_DEV_API_KEY` if set). Any failure returns `{sources: []}` with 200, so the app shows nothing.
- **Check:** <a server test that calls ?demo=1 and gets the sample shape>

```json
{"sources": [{"title": "Basil diseases and disorders", "url": "https://extension.example.edu/basil", "snippet": "Yellowing lower leaves on basil are most often caused by overwatering or poor drainage."}]}
```

### plant.preview@1: app → server

- **Call:** `POST /api/preview`. The app calls it when you tap "See it back in the pink".
- **Input:** `{plant, status, image_base64?, image_mime?, aspect?}`. With the photo the server does Runware image-to-image (strength 0.85) so the preview is *their* plant healthy again; without it, the watercolour below.
- **Output:** `{image_url}`. The server calls Runware `POST https://api.runware.ai/v1` with a one-task array `[{taskType: "imageInference", taskUUID, model: "runware:400@4", positivePrompt: "thriving healthy <plant> in a pot, soft pink watercolor illustration, pink background", width: 768, height: 1024, numberResults: 1}]` and `RUNWARE_API_KEY`; the URL is `data[0].imageURL`. 15 s timeout; errors `{"error"}` with 4xx/5xx, and the app then says "Preview unavailable".
- **Check:** <a server test that posts the sample with ?demo=1 and gets an image_url>

```json
{"image_url": "https://im.runware.ai/image/ws/0.5/ii/example.jpg"}
```

### plant.repot@1: app → server

- **Call:** `POST /api/repot`. The app calls it from the result's "How to repot" button and shows a LEGO-booklet guide.
- **Input:** `{plant, status?, summary?, spot?: {kind, sun}}`.
- **Output:** `{plant, when_to_repot, pot: {size, type, drainage}, mix: [{part, percent, why}], tools: [string], steps: [{n, title, text, picture, image_url|null}], aftercare: [string], avoid: [string]}`. One TrustedRouter call writes the guide (6–7 steps); one Runware request draws every step (`image_url`, null if Runware is off or fails). Errors `{"error"}`; the app then hides the booklet. `?demo=1` returns a seeded basil guide without pictures.
- **Check:** `npm --prefix server test`

```json
{"plant": "Basil", "when_to_repot": "When roots poke out of the drainage holes; spring is best.", "pot": {"size": "1–2 inches wider", "type": "Terracotta", "drainage": "At least one hole"}, "mix": [{"part": "Potting mix", "percent": 60, "why": "Holds nutrients"}, {"part": "Perlite", "percent": 40, "why": "Drainage"}], "tools": ["Trowel"], "steps": [{"n": 1, "title": "Mix the soil", "text": "Stir the mix in a bowl.", "picture": "a bowl of soil being stirred", "image_url": null}], "aftercare": ["Keep out of harsh sun for 3 days"], "avoid": ["A pot much bigger than the roots"]}
```

## Check

`./check` must pass on `main` at all times. It runs:

- `agentchat facts --check` (each interface's `Check:` line)
- `npm --prefix server test`

## Git

Everyone pushes to `main` with `/ship`: check, explain-back, human OK, rebase, check, push. No long-lived branches.

## Out of scope

The garden planner (cut at 18:55: no space grid, plan, plant picker or layout), the meeting-copilot idea (Pinkity / Huddle), accounts and login, diagnosis history, watering reminders and push notifications, and anything B2B.
