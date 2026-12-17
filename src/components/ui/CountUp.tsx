"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatSignedVnd as signedVnd } from "@/lib/money";

const DURATION = 600;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A VND amount that counts up from zero once when it mounts, and glides to a new value when it changes
 * (live sync, a saved entry). The final value is in the server HTML and for screen readers;
 * reduced motion shows it straight away.
 */
export default function CountUp({ value, className = "" }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);
  const live = useRef(0);

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = from.current ?? 0;
    from.current = value;
    if (start === value) return setShown(value);
    let raf = 0;
    let finished = false;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / DURATION);
      live.current = start + (value - start) * easeOut(t);
      setShown(live.current);
      if (t < 1) raf = requestAnimationFrame(tick);
      else finished = true;
    };
    live.current = start;
    setShown(start);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // cut short (a newer value, or Strict Mode's second run): the next run starts where this one did
      if (!finished) from.current = live.current;
    };
  }, [value]);

  return (
    <span className={className}>
      <span aria-hidden>
        {signedVnd(shown).slice(0, -1)}
        <span className="cur">đ</span>
      </span>
      <span className="sr-only">{signedVnd(value)}</span>
    </span>
  );
}
