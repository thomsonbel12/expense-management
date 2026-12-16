import { useSyncExternalStore } from "react";
import { TOKENS } from "./theme-tokens";

export type ThemePref = "auto" | "light" | "dark";
export type Theme = "light" | "dark";
export { THEME_INIT_SCRIPT, THEME_KEY } from "./theme-script";
import { THEME_KEY } from "./theme-script";

const PREFS: readonly string[] = ["auto", "light", "dark"];

/** Stored preference; junk, missing storage or a storage that throws all read as "auto". */
export function readPref(storage: Pick<Storage, "getItem"> | null | undefined): ThemePref {
  try {
    const v = storage?.getItem(THEME_KEY);
    return v && PREFS.includes(v) ? (v as ThemePref) : "auto";
  } catch {
    return "auto";
  }
}

export function writePref(storage: Pick<Storage, "setItem"> | null | undefined, pref: ThemePref): void {
  try {
    storage?.setItem(THEME_KEY, pref);
  } catch {
    // private mode or blocked storage: the choice just lasts until reload
  }
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  return pref === "auto" ? (systemDark ? "dark" : "light") : pref;
}

export function applyTheme(doc: Document, theme: Theme): void {
  doc.documentElement.dataset.theme = theme;
  doc.documentElement.style.colorScheme = theme;
  // keep the status bar color in step, also when the person forced a theme against the system's
  const color = TOKENS[theme]["sky-top"];
  const metas = doc.querySelectorAll('meta[name="theme-color"]');
  if (metas.length === 0) {
    const meta = doc.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    doc.head.appendChild(meta);
  } else {
    metas.forEach((m) => m.setAttribute("content", color));
  }
}

export function watchSystem(mql: MediaQueryList, onChange: (dark: boolean) => void): () => void {
  const listener = (e: { matches: boolean }) => onChange(e.matches);
  mql.addEventListener("change", listener);
  return () => mql.removeEventListener("change", listener);
}

function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The theme on screen right now (follows the picker, the phone in "Tự động", other tabs). "light" while rendering on the server. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );
}
