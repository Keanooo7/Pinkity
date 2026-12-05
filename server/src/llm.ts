// One OpenAI-compatible chat call through NYTE TrustedRouter, returning parsed JSON.

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export async function chatJSON(model: string, system: string, user: string | Part[], maxTokens = 2000): Promise<any> {
  const key = process.env.TRUSTEDROUTER_API_KEY;
  if (!key) throw new HttpError(503, "TRUSTEDROUTER_API_KEY is not set; use ?demo=1 or add it to server/.env");
  const base = process.env.TRUSTEDROUTER_BASE_URL ?? "https://api.trustedrouter.com/v1";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      // Caps the upfront credit hold TrustedRouter reserves per request (HTTP 402 when credits run low).
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new HttpError(502, `model call failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const body: any = await res.json();
  const text: string = body.choices?.[0]?.message?.content ?? "";
  // Some models wrap JSON in a code fence even in JSON mode.
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    return JSON.parse(json);
  } catch {
    throw new HttpError(502, `model returned non-JSON: ${text.slice(0, 200)}`);
  }
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
