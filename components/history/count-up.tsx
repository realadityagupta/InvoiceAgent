"use client";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * A number that rolls up to its value (and rolls again when it changes).
 * The server renders the real value, so crawlers, link previews and no-JS visitors never see 0;
 * the roll-up from 0 starts before the first paint, so there's no flash of the final number.
 */
export function CountUp({ value, ms = 700 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const last = useRef<number | null>(null); // null until the first animation: roll up from 0
  useLayoutEffect(() => {
    const from = last.current ?? 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || from === value;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = still ? 1 : Math.min(1, (now - start) / ms);
      const next = Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)));
      last.current = next;
      setShown(next);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    tick(start); // first frame synchronously, before paint
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{shown}</>;
}
