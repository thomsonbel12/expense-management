"use client";

import { useEffect } from "react";
import { applyTheme, readPref, resolveTheme, watchSystem } from "@/lib/theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Keeps the page in step with the phone while the preference is "Tự động", and with other tabs. */
export default function ThemeSync() {
  useEffect(() => {
    const mql = window.matchMedia(DARK_QUERY);
    const sync = (systemDark: boolean) => applyTheme(document, resolveTheme(readPref(localStorage), systemDark));
    sync(mql.matches);
    const stop = watchSystem(mql, sync);
    const onStorage = () => sync(mql.matches);
    window.addEventListener("storage", onStorage);
    return () => {
      stop();
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}
