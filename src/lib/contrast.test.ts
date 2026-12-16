import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, over } from "./contrast";
import { TOKENS } from "./theme-tokens";
import type { Theme } from "./theme";

describe("contrast helpers", () => {
  it("computes ratios", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#1B2340", "#FFFFFF")).toBeGreaterThan(13);
  });
  it("composites rgba over a hex", () => {
    const got = over("rgba(255,255,255,.55)", "#000000");
    const want = [0x8c, 0x8c, 0x8c];
    const ch = [1, 3, 5].map((i) => parseInt(got.slice(i, i + 2), 16));
    ch.forEach((c, i) => expect(Math.abs(c - want[i])).toBeLessThanOrEqual(1));
  });
});

// darkest and lightest scene colors a glass panel can sit over
const SCENE: Record<Theme, { darkest: string; lightest: string }> = {
  light: { darkest: "#245536", lightest: "#A9D6F0" },
  dark: { darkest: "#030807", lightest: "#173246" },
};
const ALL_TEXT = ["text", "muted", "tim-text", "vao", "ra-warn", "no"];
// glass (.55) is for panels over open sky with no money text: checked on the lightest scene only.
// glass-strong (nav, entry bar, sheets): text, muted and links on every scene.
// glass-list (.85) holds amounts and small status text, so it must pass for everything on every scene.
const SURFACES: { key: string; tokens: string[]; scenes: ("darkest" | "lightest")[] }[] = [
  { key: "glass", tokens: ["text", "muted"], scenes: ["lightest"] },
  { key: "glass-strong", tokens: ["text", "muted", "tim-text"], scenes: ["darkest", "lightest"] },
  { key: "glass-list-bg", tokens: ALL_TEXT, scenes: ["darkest", "lightest"] },
];

describe.each(["light", "dark"] as const)("%s theme contrast", (theme) => {
  const t = TOKENS[theme];
  for (const { key, tokens, scenes } of SURFACES) {
    for (const where of scenes) {
      it.each(tokens)(`%s on ${key} over ${where} scene`, (tok) => {
        expect(contrastRatio(t[tok], over(t[key], SCENE[theme][where]))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it.each(["text", "muted"])("%s on the sky behind the hero amount", (tok) => {
    expect(contrastRatio(t[tok], t["sky-top"])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(ALL_TEXT)("%s on the solid fallback card", (tok) => {
    expect(contrastRatio(t[tok], t.card)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([
    ["ra-warn", "on-ra-warn"],
    ["text", "on-ink"],
  ])("text on a %s fill uses %s", (fill, on) => {
    expect(contrastRatio(t[on], t[fill])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["text", "muted", "tim-text"])("%s on an input fill over a sheet", (tok) => {
    for (const where of ["darkest", "lightest"] as const) {
      const sheet = over(t["glass-strong"], SCENE[theme][where]);
      expect(contrastRatio(t[tok], over(t.field, sheet))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("tim-text on a tim-soft fill (selected chip, stamp, notice)", () => {
    expect(contrastRatio(t["tim-text"], t["tim-soft"])).toBeGreaterThanOrEqual(4.5);
  });
  it("white text on a primary button fill uses on-tim", () => {
    expect(contrastRatio(t["on-tim"], t.tim)).toBeGreaterThanOrEqual(4.5);
  });
  it("focus ring (tim-text) reaches 3:1 on the card", () => {
    expect(contrastRatio(t["tim-text"], t.card)).toBeGreaterThanOrEqual(3);
  });
});

describe("globals.css mirrors TOKENS", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  it.each(["light", "dark"] as const)("%s values appear in the stylesheet", (theme) => {
    for (const [k, v] of Object.entries(TOKENS[theme])) {
      expect(css, `${theme} ${k}`).toContain(`--${k}: ${v}`);
    }
  });
});
