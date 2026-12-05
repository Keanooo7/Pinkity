// voice.speak@1 (OpenAI text-to-speech) and care.sources@1 (Context.dev web search).
import { HttpError } from "./llm.ts";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const STATUS_WORDS: Record<string, string> = {
  in_the_pink: "healthy and happy",
  needs_care: "a bit unwell but hopeful",
  critical: "in real trouble",
};
const VOICES = ["coral", "shimmer", "sage", "ballad", "verse", "nova"];

/** voice.speak@1: returns MP3 bytes of the plant speaking `text`. */
export async function speak(body: any): Promise<Buffer> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new HttpError(503, "voice unavailable: OPENAI_API_KEY is not set");
  const text = str(body?.text).slice(0, 600);
  if (!text) throw new HttpError(400, "text is required");
  const plant = str(body?.plant).slice(0, 60) || "plant";
  const mood = STATUS_WORDS[str(body?.status)] ?? "hopeful";
  // A stable voice per plant name, so your basil always sounds like your basil.
  const voice = VOICES[[...plant.toLowerCase()].reduce((h, c) => h + c.charCodeAt(0), 0) % VOICES.length];
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.TTS_MODEL ?? "gpt-4o-mini-tts",
      voice,
      input: text,
      instructions: `Speak in the first person as a ${plant} that is ${mood}: warm, a little dramatic, hopeful.`,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const err: any = await res.json().catch(() => ({}));
    throw new HttpError(502, `OpenAI speech: ${String(err?.error?.message ?? `HTTP ${res.status}`).slice(0, 200)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/** Pages that are clearly not care guides (spam on hijacked .edu hosts, file dumps). */
const JUNK = /submission_|coverimage|\.pdf$|[?&](bnb|ref|utm_)|\/\/(stories|old|staging|study|dev|test)\./i;
/** University extension and horticulture hosts: the trustworthy ones, ranked first. */
const TRUSTED = /extension|\bext\.|\.ces\.|cahnr|ifas|agrilife|hort|garden|ipm|mastergardener|emgv/i;

/**
 * care.sources@1: up to 3 .edu pages about the plant + question, via Context.dev web search.
 * Works keyless (basic search); CONTEXT_DEV_API_KEY is used when set. Never fails: any problem gives {sources: []}.
 */
export async function sources(plant: string, q: string) {
  const key = process.env.CONTEXT_DEV_API_KEY || process.env.CONTEXT_DEV;
  const query = `${str(plant).slice(0, 60)} ${str(q).slice(0, 120)} extension site:.edu`.trim();
  try {
    const res = await fetch("https://api.context.dev/v1/web/search", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ query, numResults: 8 }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { sources: [] };
    const j: any = await res.json();
    const list = Array.isArray(j?.results) ? j.results : [];
    return {
      sources: list
        .map((r: any) => ({ title: str(r?.title).slice(0, 120), url: str(r?.url), snippet: str(r?.description ?? r?.snippet).slice(0, 240) }))
        .filter((r: any) => r.title && /^https?:\/\//.test(r.url) && !JUNK.test(r.url))
        .sort((a: any, b: any) => Number(TRUSTED.test(b.url)) - Number(TRUSTED.test(a.url)))
        .slice(0, 3),
    };
  } catch {
    return { sources: [] };
  }
}
