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
const TEXT_TOKENS = ["text", "muted", "tim-text", "vao", "ra-warn", "no"];

describe.each(["light", "dark"] as const)("%s theme contrast", (theme) => {
  const t = TOKENS[theme];
  for (const [where, bg] of Object.entries(SCENE[theme])) {
    for (const key of ["glass", "glass-strong"]) {
      it.each(TEXT_TOKENS)(`%s on ${key} over ${where} scene`, (tok) => {
        expect(contrastRatio(t[tok], over(t[key], bg))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it.each(["text", "muted"])("%s on the sky behind the hero amount", (tok) => {
    expect(contrastRatio(t[tok], t["sky-top"])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(TEXT_TOKENS)("%s on the solid fallback card", (tok) => {
    expect(contrastRatio(t[tok], t.card)).toBeGreaterThanOrEqual(4.5);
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
