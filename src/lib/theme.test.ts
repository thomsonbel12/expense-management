// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { THEME_INIT_SCRIPT, THEME_KEY, applyTheme, readPref, resolveTheme, watchSystem, writePref } from "./theme";

const store = (value: string | null) => ({ getItem: () => value });
const throwing = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("readPref", () => {
  it.each(["auto", "light", "dark"] as const)("returns stored %s", (v) => {
    expect(readPref(store(v))).toBe(v);
  });
  it("falls back to auto for null storage, missing key, junk and throwing storage", () => {
    expect(readPref(null)).toBe("auto");
    expect(readPref(undefined)).toBe("auto");
    expect(readPref(store(null))).toBe("auto");
    expect(readPref(store("purple"))).toBe("auto");
    expect(readPref(throwing)).toBe("auto");
  });
});

describe("writePref", () => {
  it("writes under the key and never throws", () => {
    const setItem = vi.fn();
    writePref({ setItem }, "dark");
    expect(setItem).toHaveBeenCalledWith(THEME_KEY, "dark");
    expect(() => writePref(throwing, "light")).not.toThrow();
    expect(() => writePref(null, "light")).not.toThrow();
  });
});

describe("resolveTheme", () => {
  it("follows the system only in auto", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("watchSystem", () => {
  it("reports changes until unsubscribed", () => {
    let listener: ((e: { matches: boolean }) => void) | undefined;
    const mql = {
      addEventListener: (_: string, l: typeof listener) => (listener = l),
      removeEventListener: (_: string, l: typeof listener) => {
        if (listener === l) listener = undefined;
      },
    } as unknown as MediaQueryList;
    const onChange = vi.fn();
    const stop = watchSystem(mql, onChange);
    listener?.({ matches: true });
    expect(onChange).toHaveBeenCalledWith(true);
    stop();
    expect(listener).toBeUndefined();
  });
});

describe("applyTheme theme-color", () => {
  it("updates existing theme-color metas and inserts one when missing", () => {
    document.head.innerHTML = "";
    applyTheme(document, "dark");
    const inserted = document.querySelectorAll('meta[name="theme-color"]');
    expect(inserted).toHaveLength(1);
    expect(inserted[0].getAttribute("content")).toBe("#070b22");
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#a9d6f0"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#070b22">';
    applyTheme(document, "light");
    const all = [...document.querySelectorAll('meta[name="theme-color"]')];
    expect(all).toHaveLength(2);
    all.forEach((m) => expect(m.getAttribute("content")).toBe("#a9d6f0"));
  });
});

describe("applyTheme", () => {
  it("sets data-theme and color-scheme", () => {
    applyTheme(document, "dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });
});

describe("THEME_INIT_SCRIPT", () => {
  const run = (stored: string | null, systemDark: boolean) => {
    document.documentElement.removeAttribute("data-theme");
    vi.stubGlobal("localStorage", { getItem: () => stored });
    vi.stubGlobal("matchMedia", () => ({ matches: systemDark }));
    new Function(THEME_INIT_SCRIPT)();
    vi.unstubAllGlobals();
    return document.documentElement.dataset.theme;
  };
  it("applies the stored or system theme before paint", () => {
    expect(run("dark", false)).toBe("dark");
    expect(run("light", true)).toBe("light");
    expect(run(null, true)).toBe("dark");
    expect(run("junk", false)).toBe("light");
  });
});
