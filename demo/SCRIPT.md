# In the Pink: demo script (diagnosis only; the planner was cut at 18:55)

Props: the demo iPhone with the app open (Safari → `http://<Mac IP>:8787`, or Brendan's `app/`), and a real struggling plant.
Backup: tap the 🌸 logo 5 times for demo mode (seeded answer, no network), plus a screen recording of one full run.

## 0:00–0:20 The problem
"Your plant is dying and you don't know why. Plant-ID apps tell you it's basil. Google gives you twelve contradictory
blog posts. Neither knows your plant lives on a cold, overcast balcony."

## 0:20–0:35 What it is
"In the Pink is a plant doctor that knows your plant's situation: where it lives, how much sun it gets, your zone and
today's weather. It tells you what to check and what to do today."

## 0:35–2:15 Live
1. Hold up the plant and take its photo in the app.
2. Type "Basil" and tap the chip **Why are the leaves yellow?**
3. Pick **Balcony** and **Partial sun**; zip 94401 is remembered.
4. Tap **Diagnose** (about 5 s) and walk through:
   - the status and the one-sentence answer to the question
   - the chips: Zone 10a, *today's real weather*, balcony with partial sun
   - "Likely causes", ranked, each with a check you can do in under a minute. Do one live (finger in the soil).
   - "Do today": tick one off
   - "See an expert if": it knows its limits

## 2:15–2:45 How it's built (sponsors)
- "Every model call goes through **NYTE TrustedRouter**: photos of your home are never logged."
- "**OpenAI**'s vision model is the doctor (`gpt-5.4-mini`, via TrustedRouter)."
- "Zone from the zip code, weather from Open-Meteo, so the advice fits today."

## 2:45–3:00 Close
"Plant-ID apps know the plant. In the Pink knows its situation."

## If something breaks
- Network down: tap the logo 5 times for demo mode.
- A weird answer: "It's AI and it tells you its confidence. Retake the photo closer, with the undersides." Then move on.
