// One OpenAI-compatible chat call through NYTE TrustedRouter, returning parsed JSON.

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export async function chatJSON(model: string, system: string, user: string | Part[], maxTokens = 2000): Promise<any> {
  const key = process.env.TRUSTEDROUTER_API_KEY;
  if (!key) throw new HttpError(503, "TRUSTEDROUTER_API_KEY is not set; use ?demo=1 or add it to server/.env");
  const base = process.env.TRUSTEDROUTER_BASE_URL ?? "https://api.trustedrouter.com/v1";
  const call = async (budget: number, effort: string | undefined) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        // Caps the upfront credit hold TrustedRouter reserves per request (HTTP 402 when credits run low).
        max_tokens: budget,
        // Reasoning models spend hidden tokens from max_tokens; keep it low so the answer itself isn't cut off.
        ...(effort ? { reasoning_effort: effort } : {}),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    }).catch((e) => {
      throw new HttpError(504, `model call timed out or failed: ${e.message}`);
    });
    if (!res.ok) return { ok: false as const, status: res.status, err: (await res.text()).slice(0, 300) };
    const body: any = await res.json();
    const choice = body.choices?.[0];
    return { ok: true as const, text: String(choice?.message?.content ?? ""), finish: String(choice?.finish_reason ?? "") };
  };

  const effort = process.env.REASONING_EFFORT ?? "low";
  let r = await call(maxTokens, effort);
  // A provider that doesn't accept reasoning_effort: retry once without it.
  if (!r.ok && r.status === 400 && /reasoning/i.test(r.err)) r = await call(maxTokens, undefined);
  // Budget used up before the JSON finished: retry once with double the budget.
  if (r.ok && (r.finish === "length" || !r.text.includes("}"))) r = await call(maxTokens * 2, effort);
  if (!r.ok) throw new HttpError(502, `model call failed (${r.status}): ${r.err}`);

  // Some models wrap JSON in a code fence even in JSON mode.
  const json = r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1);
  try {
    return JSON.parse(json);
  } catch {
    throw new HttpError(502, `model returned non-JSON (finish: ${r.finish}): ${r.text.slice(0, 200)}`);
  }
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
