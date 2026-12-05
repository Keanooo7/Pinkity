> **18:55 update: the planner is cut. The app is the plant doctor only (CONTRACT.md, plant.diagnose@2).**
> brendan: the doctor + result screens in `app/` only. alistair: server is done and live, `web/` is a working fallback.
> The planner tasks below (B2, B3) are void.

# In the Pink: plan for tonight (written 18:40; submissions close 20:45)

Spec, owners and interfaces live in `CONTRACT.md`. This file is who does what and when.

## Status at 18:40

- `server/` is on main (0b183cd): `GET /api/zone`, `POST /api/plan`, `POST /api/diagnose`, all with `?demo=1`.
  `./check` passes. Live zone lookup works. Live plan and diagnosis need a TrustedRouter key (step A1).
- Run it: `npm --prefix server start` (port 8787). Alistair's Mac: `http://10.0.0.187:8787` on the venue Wi-Fi.
- `app/` doesn't exist yet.

## brendan: `app/` (everything on the phone)

Build every screen against `?demo=1` first, so nothing waits on the server or a key. Platform is Brendan's choice.
If it's native iOS, allow plain http to the server (ATS exception) until we have an HTTPS URL.

| # | Task | Done when |
|---|---|---|
| B1 | Zip screen → `GET /api/zone` → big zone badge ("Zone 10a") | 94401 shows 10a |
| B2 | Space picker (windowsill / balcony / backyard) + grid painter: tapping a cell cycles full → partial → shade → empty, in 3 pink shades | 6×4 balcony paints and sends `cells` |
| B3 | Plan screen from `POST /api/plan`: the grid with an emoji per cell, tap a cell for `why`, then cards for companions, avoid, and the pink pick | The demo plan renders |
| B4 | Plant doctor: camera or photo picker + "what plant is this?" field → resize to ~1024 px JPEG → `POST /api/diagnose` with `plan_id` → result card coloured by status | The demo diagnosis renders, then a real photo works |
| B5 | Pink design pass: gradient backgrounds, rounded cards, a haptic when the plan and diagnosis land, works at 375 px | Looks fully pink on the demo phone |
| B6 | A hidden demo toggle that adds `?demo=1` to every call | The demo runs in airplane mode |

With two agents: one takes B1–B3, the other B4–B5. B6 goes to whoever finishes first.

## alistair: `server/` + `demo/`

| # | Task | Done when |
|---|---|---|
| A1 | **Human:** create a TrustedRouter key (trustedrouter.com → console → API keys, free) and paste it into `server/.env` | `GET /api/health` shows `"live": true` |
| A2 | Live-test the plan and diagnosis with real grids and real plant photos; tune the prompts | Three sensible plans and two correct diagnoses |
| A3 | Make the server reachable from the demo phone: same Wi-Fi now, a public HTTPS URL if the app needs one | The app on Brendan's phone hits the live server |
| A4 | Demo script, a real sad plant (or a photo of one) as a prop, the pitch, a backup screen recording | Rehearsed once, end to end |

## Stretch (only once B1–B4 and A1–A3 are done; both humans agree first, since these change `CONTRACT.md`)

- **The plant talks back:** the diagnosis spoken in the plant's voice (OpenAI text-to-speech). The best stage moment.
- **Pink garden mode:** the plan favours pink-flowering and pink-fruiting plants.
- **Sources:** Context.dev pulls local planting guidance, shown as "Sources" under the plan.

## Timeline

| Time | Goal |
|---|---|
| 19:30 | B1–B3 render from demo data; A1–A2 done |
| 20:00 | B4 works with a real photo against the live server (A3) |
| 20:15 | Pink pass (B5) and demo toggle (B6) done; stretch only if all green |
| 20:30 | Rehearse the 3-minute demo, record a backup video |
| 20:40 | Submit (method TBC with the organisers) |

## Open (humans)

- How to submit: ask the organisers.
- Whether any sponsor prizes exist, which would decide which stretch item comes first.
