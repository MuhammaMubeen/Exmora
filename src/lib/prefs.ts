"use client";

/**
 * User preferences + local persistence.
 * BYTEFORGE STUDIO has NO accounts and NO authentication: everything a user
 * creates is stored in this browser's localStorage under the `byteforge:*`
 * namespace and can be exported / imported as JSON at any time.
 */

export type ThemeId = "neon" | "crt" | "glass";

export type Prefs = {
  theme: ThemeId;
  reducedMotion: boolean;
  sound: boolean;
  speed: number; // default execution speed for simulators (ms per step)
};

export const DEFAULT_PREFS: Prefs = {
  theme: "neon",
  reducedMotion: false,
  sound: false,
  speed: 350,
};

export const THEME_OPTIONS: { id: ThemeId; name: string; blurb: string }[] = [
  { id: "neon", name: "Cyberpunk Neon", blurb: "Deep navy, restrained cyan & green" },
  { id: "crt", name: "Vintage CRT", blurb: "Green phosphor, scanlines" },
  { id: "glass", name: "Glassmorphism", blurb: "Frosted surfaces, soft light" },
];

const NS = "byteforge:";

export function readKey<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(NS + key);
    if (raw == null) return fallback;
    return { ...(fallback as object), ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function writeKey(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NS + key, JSON.stringify(value));
  } catch {
    /* quota exceeded / private mode — persistence is best-effort */
  }
}

export function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(NS + key);
  } catch {
    return null;
  }
}

export function removeKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(NS + key);
  } catch {
    /* ignore */
  }
}

export function applyPrefs(p: Prefs): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.dataset.motion = p.reducedMotion ? "reduced" : "full";
}

/* ---------------- history (recent activity) ---------------- */

export type ActivityKind = "number" | "logic" | "alu" | "cpu" | "assembly" | "memory";
export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  label: string;
  detail: string;
  at: number;
};

export function getActivity(): ActivityItem[] {
  return readKey<ActivityItem[]>("activity", []) as unknown as ActivityItem[];
}

export function logActivity(kind: ActivityKind, label: string, detail: string): void {
  const list = getActivity();
  const next: ActivityItem[] = [
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind, label, detail, at: Date.now() },
    ...list,
  ].slice(0, 24);
  writeKey("activity", next);
}

/* ---------------- generic saved collections ---------------- */

export type SavedRecord = {
  id: string;
  name: string;
  updatedAt: number;
  payload: unknown;
};

export function readCollection(key: string): SavedRecord[] {
  return (readKey<SavedRecord[]>(key, []) ?? []) as unknown as SavedRecord[];
}

export function saveRecord(key: string, name: string, payload: unknown): SavedRecord[] {
  const rec: SavedRecord = {
    id: `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    updatedAt: Date.now(),
    payload,
  };
  const next = [rec, ...readCollection(key)].slice(0, 60);
  writeKey(key, next);
  return next;
}

export function updateRecord(key: string, id: string, name: string, payload: unknown): SavedRecord[] {
  const next = readCollection(key)
    .map((r) => (r.id === id ? { ...r, name, payload, updatedAt: Date.now() } : r))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  writeKey(key, next);
  return next;
}

export function deleteRecord(key: string, id: string): SavedRecord[] {
  const next = readCollection(key).filter((r) => r.id !== id);
  writeKey(key, next);
  return next;
}

/* ---------------- export / import ---------------- */

export function exportAll(): string {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(NS)) {
      const raw = window.localStorage.getItem(k);
      try {
        data[k.slice(NS.length)] = raw ? JSON.parse(raw) : null;
      } catch {
        data[k.slice(NS.length)] = raw;
      }
    }
  }
  return JSON.stringify({ app: "byteforge-studio", version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
}

export function importAll(json: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(json);
    if (parsed?.app !== "byteforge-studio" || typeof parsed.data !== "object" || !parsed.data) {
      return { ok: false, count: 0, error: "Not a BYTEFORGE export file." };
    }
    let count = 0;
    for (const [k, v] of Object.entries(parsed.data as Record<string, unknown>)) {
      window.localStorage.setItem(NS + k, JSON.stringify(v));
      count++;
    }
    return { ok: true, count };
  } catch (e) {
    return { ok: false, count: 0, error: e instanceof Error ? e.message : "Invalid JSON." };
  }
}

/* ---------------- tiny sound engine (optional, off by default) ---------------- */

let ctx: AudioContext | null = null;
export function beep(kind: "tap" | "ok" | "error", enabled: boolean): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === "error" ? "square" : "triangle";
    osc.frequency.value = kind === "ok" ? 720 : kind === "error" ? 180 : 440;
    gain.gain.value = 0.05;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    /* audio is strictly optional */
  }
}
