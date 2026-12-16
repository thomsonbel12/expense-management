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

// Colors sampled from the real art (public/scenes/*.webp, 576x1024) with PIL after a 12px gaussian
// blur (frosted glass averages what is behind it). Per region: the lightest and darkest blurred pixel,
// and the 2nd/98th percentile of the sharp pixels in "raw" (small stars and flowers; hero text is
// checked against these too). Regions, in art pixels:
//   hero  = x 71-400, y 49-279     (title and amount, about y 40-230 of an 844px phone, left side)
//   mid   = x 120-456, y 360-720   (the open middle that glass cards sit on)
//   body  = x 0-576,  y 279-1024   (everything below the hero: lists, entry bar, nav, sheets)
// Panels are .glass/.glass-strong/.glass-list at their current opacities; a later task makes them
// more transparent, so keep the numbers per region (not one worst case) and re-run the tests.
type Region = { lightest: string; darkest: string; rawLightest: string; rawDarkest: string };
const SCENE: Record<Theme, { hero: Region; mid: Region; body: Region }> = {
  light: {
    hero: { lightest: "#F8FAF0", darkest: "#A8AA8A", rawLightest: "#F9FCF5", rawDarkest: "#A49481" },
    mid: { lightest: "#FEFCF0", darkest: "#D0D7B1", rawLightest: "#FFFDF0", rawDarkest: "#E5EECC" },
    body: { lightest: "#FEFCF0", darkest: "#B09581", rawLightest: "#FEFCF0", rawDarkest: "#7F9872" },
  },
  dark: {
    hero: { lightest: "#7D7262", darkest: "#141831", rawLightest: "#BCAC92", rawDarkest: "#131732" },
    mid: { lightest: "#A87A60", darkest: "#151931", rawLightest: "#518086", rawDarkest: "#151934" },
    body: { lightest: "#B58689", darkest: "#151830", rawLightest: "#B2A09C", rawDarkest: "#191831" },
  },
};
const ALL_TEXT = ["text", "muted", "tim-text", "vao", "ra-warn", "no"];
type Where = "lightest" | "darkest" | "rawLightest" | "rawDarkest";
const WHERE: Where[] = ["lightest", "darkest", "rawLightest", "rawDarkest"];
// glass (.55) holds stat cards and text without money: the open middle only.
// glass-strong (nav, entry bar, sheets): text, muted and links anywhere below the hero.
// glass-list (.85) holds amounts and small status text, so it must pass for everything, anywhere below the hero.
const SURFACES: { key: string; tokens: string[]; region: "mid" | "body" }[] = [
  { key: "glass", tokens: ["text", "muted"], region: "mid" },
  { key: "glass-strong", tokens: ["text", "muted", "tim-text"], region: "body" },
  { key: "glass-list-bg", tokens: ALL_TEXT, region: "body" },
];

describe.each(["light", "dark"] as const)("%s theme contrast", (theme) => {
  const t = TOKENS[theme];
  for (const { key, tokens, region } of SURFACES) {
    for (const where of WHERE) {
      it.each(tokens)(`%s on ${key} over the ${region} ${where} art`, (tok) => {
        expect(contrastRatio(t[tok], over(t[key], SCENE[theme][region][where]))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  // the hero text sits straight on the art, under the hero scrim
  for (const where of WHERE) {
    it.each(["text", "muted"])(`%s on the hero ${where} art under the scrim`, (tok) => {
      expect(contrastRatio(t[tok], over(t["hero-scrim"], SCENE[theme].hero[where]))).toBeGreaterThanOrEqual(4.5);
    });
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
    for (const where of WHERE) {
      const sheet = over(t["glass-strong"], SCENE[theme].body[where]);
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
