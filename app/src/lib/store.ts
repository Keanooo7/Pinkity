// Everything the app remembers between visits, in localStorage. No accounts, no cloud.
import type { Diagnosis, Spot } from "./api";

export type HistoryEntry = { diagnosis: Diagnosis; plantName: string; at: number };

const HISTORY = "inthepink.history";
const PREFS = "inthepink.prefs";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const loadHistory = () => read<HistoryEntry[]>(HISTORY) ?? [];
export function addHistory(e: HistoryEntry): void {
  localStorage.setItem(HISTORY, JSON.stringify([e, ...loadHistory()].slice(0, 20)));
}

// The zip and spot are remembered so the next checkup is one photo away.
export type Prefs = { zip?: string; spot?: Spot };
export const loadPrefs = () => read<Prefs>(PREFS) ?? {};
export const savePrefs = (p: Prefs) => localStorage.setItem(PREFS, JSON.stringify(p));

export function buzz(ms = 30): void {
  navigator.vibrate?.(ms);
}
