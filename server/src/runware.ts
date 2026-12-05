// plant.preview@1: "Back in the pink". With a photo, Runware redraws the user's own plant healthy again (image-to-image);
// without one, a pink watercolour of a healthy <plant> (the contract's base shape).
import { HttpError } from "./llm.ts";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Width and height (multiples of 64, about 0.8 MP) for an aspect ratio w/h. */
export function sizeFor(aspect: number) {
  const a = Number.isFinite(aspect) && aspect > 0 ? Math.min(2, Math.max(0.5, aspect)) : 0.75;
  const area = 768 * 1024;
  const snap = (n: number) => Math.max(512, Math.min(1536, Math.round(n / 64) * 64));
  return { width: snap(Math.sqrt(area * a)), height: snap(Math.sqrt(area / a)) };
}

export async function previewHealthy(body: any) {
  const key = process.env.RUNWARE_API_KEY;
  if (!key) throw new HttpError(503, "Preview unavailable: RUNWARE_API_KEY is not set");
  const image = str(body?.image_base64).replace(/^data:[^,]*,/, "");
  const mime = body?.image_mime === "image/png" ? "image/png" : "image/jpeg";
  const hasPhoto = image.length >= 100;
  const plant = str(body?.plant).slice(0, 60) || "plant";
  const { width, height } = hasPhoto ? sizeFor(Number(body?.aspect)) : { width: 768, height: 1024 };

  const photo = `data:${mime};base64,${image}`;
  // Best: Google Imagen 4 edits the photo itself (same pot, same place, plant healed); ~7-8 s, square only.
  // Fallback: FLUX Schnell image-to-image (~3 s), also the text-only watercolour when there's no photo.
  const tries: Record<string, unknown>[] = [];
  if (hasPhoto)
    tries.push({
      model: process.env.RUNWARE_PREVIEW_MODEL ?? "google:4@1",
      positivePrompt:
        `Make this ${plant} fully healthy and thriving: lush, deep green leaves, no yellowing, no spots, no pests. ` +
        `Keep the same pot, framing and background; add soft warm pink-tinted morning light. Photorealistic.`,
      referenceImages: [photo],
      width: 1024,
      height: 1024,
    });
  tries.push({
    model: process.env.RUNWARE_MODEL ?? "runware:100@1",
    positivePrompt: hasPhoto
      ? `The same ${plant} in the same pot and the same place, fully recovered and thriving: lush, healthy, deep green vibrant leaves, ` +
        `no yellowing, no spots, no pests, moist healthy soil, soft warm pink-tinted morning light, natural photo, sharp focus`
      : `thriving healthy ${plant} in a pot, soft pink watercolor illustration, pink background`,
    ...(hasPhoto ? { seedImage: photo, strength: Number(process.env.RUNWARE_STRENGTH ?? 0.85) } : {}),
    width,
    height,
  });

  let lastError = "";
  for (const t of tries) {
    const task = { taskType: "imageInference", taskUUID: crypto.randomUUID(), numberResults: 1, outputType: "URL", outputFormat: "JPG", ...t };
    try {
      const res = await fetch("https://api.runware.ai/v1", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify([task]),
        signal: AbortSignal.timeout(20_000),
      });
      const json: any = await res.json().catch(() => ({}));
      const url = json?.data?.find((d: any) => d?.imageURL)?.imageURL;
      if (res.ok && url) return { image_url: String(url), plant, width: Number(t.width), height: Number(t.height), model: String(t.model) };
      lastError = String(json?.errors?.[0]?.message ?? json?.error ?? `HTTP ${res.status}`);
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    console.error(`runware preview (${t.model}):`, lastError.slice(0, 200));
  }
  throw new HttpError(502, `Runware: ${lastError.slice(0, 200)}`);
}
