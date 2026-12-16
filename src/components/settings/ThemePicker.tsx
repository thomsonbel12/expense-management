"use client";

import { useEffect, useState } from "react";
import { applyTheme, readPref, resolveTheme, watchSystem, writePref, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "auto", label: "Tự động" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Three-way light/dark choice, kept on this device. "Tự động" follows the phone, live. */
export default function ThemePicker() {
  // "auto" on the server and first client render; the stored choice is read after mount
  const [pref, setPref] = useState<ThemePref>("auto");

  useEffect(() => {
    setPref(readPref(localStorage));
  }, []);

  useEffect(() => {
    if (pref !== "auto") return;
    const mql = window.matchMedia(DARK_QUERY);
    applyTheme(document, resolveTheme("auto", mql.matches));
    return watchSystem(mql, (dark) => applyTheme(document, resolveTheme("auto", dark)));
  }, [pref]);

  function choose(next: ThemePref) {
    setPref(next);
    writePref(localStorage, next);
    applyTheme(document, resolveTheme(next, window.matchMedia(DARK_QUERY).matches));
  }

  return (
    <div role="radiogroup" aria-label="Giao diện" className="mx-4 flex gap-1 rounded-control border border-line bg-card p-1">
      {OPTIONS.map((o) => (
        <label key={o.value} className="flex-1">
          <input
            type="radio"
            name="theme"
            value={o.value}
            checked={pref === o.value}
            onChange={() => choose(o.value)}
            className="peer sr-only"
          />
          <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] text-body font-semibold text-muted peer-checked:bg-tim peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tim">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}
