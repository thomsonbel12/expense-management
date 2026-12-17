"use client";

import { useEffect, useState } from "react";
import { applyTheme, readPref, resolveTheme, writePref, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "auto", label: "Tự động" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Three-way light/dark choice, kept on this device. ThemeSync does the live following in "Tự động". */
export default function ThemePicker() {
  // "auto" on the server and first client render; the stored choice is read after mount
  const [pref, setPref] = useState<ThemePref>("auto");

  useEffect(() => {
    setPref(readPref(localStorage));
  }, []);

  function choose(next: ThemePref) {
    setPref(next);
    writePref(localStorage, next);
    applyTheme(document, resolveTheme(next, window.matchMedia(DARK_QUERY).matches));
  }

  return (
    <div role="radiogroup" aria-label="Giao diện" className="mx-4 flex gap-1 rounded-full border border-line bg-field p-1">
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
          <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-full text-body font-semibold text-muted transition-[color,transform] duration-300 active:scale-95 motion-reduce:active:scale-100 peer-checked:accent-fill peer-checked:accent-glow peer-checked:text-on-tim peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tim-text">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}
