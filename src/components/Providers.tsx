"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { applyPrefs, beep, DEFAULT_PREFS, readKey, writeKey, type Prefs } from "@/lib/prefs";

type Ctx = {
  prefs: Prefs;
  setPrefs: (patch: Partial<Prefs>) => void;
  toggleSound: () => void;
  play: (kind?: "tap" | "ok" | "error") => void;
};

const PrefsCtx = createContext<Ctx | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);

  // Server render uses DEFAULT_PREFS (deterministic HTML); stored preferences
  // are applied immediately after hydration to avoid a markup mismatch.
  useEffect(() => {
    const stored = readKey<Prefs>("prefs", DEFAULT_PREFS);
    setPrefsState(stored);
    applyPrefs(stored);
  }, []);

  const setPrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      writeKey("prefs", next);
      applyPrefs(next);
      return next;
    });
  }, []);

  const play = useCallback(
    (kind: "tap" | "ok" | "error" = "tap") => {
      beep(kind, prefs.sound);
    },
    [prefs.sound]
  );

  const toggleSound = useCallback(() => setPrefs({ sound: !prefs.sound }), [prefs, setPrefs]);

  const value = useMemo<Ctx>(() => ({ prefs, setPrefs, toggleSound, play }), [prefs, setPrefs, toggleSound, play]);

  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}

export function usePrefs(): Ctx {
  const ctx = useContext(PrefsCtx);
  if (!ctx) throw new Error("usePrefs must be used inside <Providers>");
  return ctx;
}
