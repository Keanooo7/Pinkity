// Client for CONTRACT.md's plant.diagnose@2. Calls go to /api on this origin
// (Vite proxies them to the server). Demo mode adds ?demo=1 so the server answers from seeded data.

export type Sun = "full" | "partial" | "shade";
export type SpotKind = "windowsill" | "balcony" | "backyard" | "indoor";
export type Spot = { kind: SpotKind; sun: Sun };

export type Diagnosis = {
  plant: string;
  status: "in_the_pink" | "needs_care" | "critical";
  summary: string;
  causes: string[];
  fixes: string[];
  confidence: number;
  checks?: { cause: string; confidence: "high" | "medium" | "low"; how_to_check: string }[];
  do_today?: string[];
  see_expert_if?: string;
  context?: { zone?: string; weather?: string };
};

const DEMO_KEY = "inthepink.demo";
const API_KEY = "inthepink.api";

// Where the server is. In the browser it's this origin (Vite proxies /api). In the iOS app there's no proxy, so it's
// VITE_API_BASE from the build (app/.env.production), or a URL typed into the hidden settings on the home screen.
export function apiBase(): string {
  return (localStorage.getItem(API_KEY) || import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");
}
export function setApiBase(url: string): void {
  if (url.trim()) localStorage.setItem(API_KEY, url.trim());
  else localStorage.removeItem(API_KEY);
}

export function isDemo(): boolean {
  return localStorage.getItem(DEMO_KEY) === "1";
}
export function setDemo(on: boolean): void {
  localStorage.setItem(DEMO_KEY, on ? "1" : "0");
}
// ?demo=1 in the page URL turns demo mode on, ?demo=0 turns it off.
const fromUrl = new URLSearchParams(location.search).get("demo");
if (fromUrl === "1" || fromUrl === "0") setDemo(fromUrl === "1");

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const url = apiBase() + path + (isDemo() ? (path.includes("?") ? "&" : "?") + "demo=1" : "");
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  } catch {
    throw new Error("Can't reach the garden server. Check the Wi-Fi, or turn on demo mode.");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.error ?? `The server said ${r.status}`);
  return body as T;
}

export type DiagnoseInput = {
  plant_name: string;
  image_base64: string;
  image_mime: "image/jpeg";
  question?: string;
  zip?: string;
  spot?: Spot;
};

export const diagnose = (input: DiagnoseInput) =>
  call<Diagnosis>("/api/diagnose", { method: "POST", body: JSON.stringify(input) });
