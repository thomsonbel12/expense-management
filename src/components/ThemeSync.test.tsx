// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import ThemeSync from "./ThemeSync";

let listener: ((e: { matches: boolean }) => void) | undefined;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  listener = undefined;
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: (_: string, l: typeof listener) => (listener = l),
    removeEventListener: (_: string, l: typeof listener) => {
      if (listener === l) listener = undefined;
    },
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ThemeSync", () => {
  it("flips the theme when the phone changes and the pref is auto", () => {
    render(<ThemeSync />);
    expect(document.documentElement.dataset.theme).toBe("light");
    listener?.({ matches: true });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
  it("ignores system changes when the pref is fixed", () => {
    localStorage.setItem("vhy-theme", "dark");
    render(<ThemeSync />);
    expect(document.documentElement.dataset.theme).toBe("dark");
    listener?.({ matches: false });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
  it("re-applies when another tab changes the stored pref", () => {
    render(<ThemeSync />);
    localStorage.setItem("vhy-theme", "dark");
    window.dispatchEvent(new StorageEvent("storage", { key: "vhy-theme", newValue: "dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
