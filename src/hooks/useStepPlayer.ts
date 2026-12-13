"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Generic play / pause / step-forward / step-back / reset controller used by
 * every algorithm visualiser in the lab (addition columns, division steps,
 * CPU cycles, ...). Speed is milliseconds per step.
 */
export function useStepPlayer(count: number, speedMs = 420) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCount = useRef(count);

  // when the underlying data changes, restart the player
  useEffect(() => {
    if (lastCount.current !== count) {
      lastCount.current = count;
      setIndex(0);
      setPlaying(false);
    }
  }, [count]);

  useEffect(() => {
    if (!playing) return;
    if (index >= count - 1) {
      setPlaying(false);
      return;
    }
    timer.current = setTimeout(() => setIndex((i) => Math.min(i + 1, count - 1)), speedMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, index, count, speedMs]);

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, count - 1)), [count]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);
  const reset = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && index >= count - 1) setIndex(0);
      return !p;
    });
  }, [index, count]);

  return { index, setIndex, playing, next, prev, reset, toggle, count, done: index >= count - 1 };
}
