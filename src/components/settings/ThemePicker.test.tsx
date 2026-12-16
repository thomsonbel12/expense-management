// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ThemePicker from "./ThemePicker";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ThemePicker", () => {
  it("defaults to Tự động", () => {
    render(<ThemePicker />);
    expect(screen.getByRole("radio", { name: "Tự động" })).toHaveProperty("checked", true);
  });
  it("reflects the stored preference", () => {
    localStorage.setItem("vhy-theme", "light");
    render(<ThemePicker />);
    expect(screen.getByRole("radio", { name: "Sáng" })).toHaveProperty("checked", true);
  });
  it("saves and applies a choice", () => {
    render(<ThemePicker />);
    fireEvent.click(screen.getByRole("radio", { name: "Tối" }));
    expect(localStorage.getItem("vhy-theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
  it("does not override a stored theme on open (stored dark, light system)", () => {
    localStorage.setItem("vhy-theme", "dark");
    document.documentElement.dataset.theme = "dark"; // what the init script did
    render(<ThemePicker />);
    expect(screen.getByRole("radio", { name: "Tối" })).toHaveProperty("checked", true);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
