// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { TOKENS } from "./theme-tokens";
import type { Theme } from "./theme";

describe("contrastRatio", () => {
  it("computes WCAG ratios", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(contrastRatio("#FFFFFF", "#000000")).toBe(contrastRatio("#000000", "#FFFFFF"));
  });
});

// Every surface is a solid token (no glass, no art behind text), so each pair is exact.
// Surfaces: paper (the page), raised (sheets), accent-wash (a selected or warned row).
const SURFACES = ["paper", "raised", "accent-wash"] as const;
// [foreground, background, minimum, what uses it]
type Pair = [string, string, number, string];
const PAIRS: Pair[] = [
  ...SURFACES.flatMap((bg): Pair[] => [
    ["ink", bg, 4.5, "body text, titles, amounts"],
    ["muted", bg, 4.5, "labels, captions, placeholders, inactive tabs"],
    ["accent-text", bg, 4.5, "links, errors, over-budget, expense and loss amounts, Sắp trừ"],
    ["rule-strong", bg, 3, "field underlines and outlined buttons (non-text UI, 1.4.11)"],
    ["accent", bg, 3, "focus ring, active tab tick, today marker (non-text UI)"],
    ["gain", bg, 4.5, "income amounts"],
  ]),
  ["on-accent", "accent", 4.5, "label of the primary button"],
  ["paper", "ink", 4.5, "toast and selected tag (paper text on an ink fill)"],
];

describe.each(["light", "dark"] as Theme[])("%s theme pairs meet WCAG AA", (theme) => {
  const t = TOKENS[theme];
  it.each(PAIRS)("%s on %s ≥ %s (%s)", (fg, bg, min) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});

// The navy band on Trang chính (.band swaps these in for paper, ink, …): the same rules, on the band.
const BAND_SURFACES = ["band-paper", "band-raised", "band-accent-wash"] as const;
const BAND_PAIRS: Pair[] = BAND_SURFACES.flatMap((bg): Pair[] => [
  ["band-ink", bg, 4.5, "hero figure, title"],
  ["band-muted", bg, 4.5, "labels and the comparison line"],
  ["band-accent-text", bg, 4.5, "over budget, Đặt, Ra"],
  ["band-gain", bg, 4.5, "Vào"],
  ["band-rule-strong", bg, 3, "budget rule on the sparkline (non-text UI)"],
  ["band-accent", bg, 3, "today dot, spend line (non-text UI)"],
  ["band-meter", bg, 3, "budget meter fill (non-text UI)"],
]);

// Category marks: the glyph on its own wash tile, and the pigment as a bar on the page (non-text UI).
const PIGMENTS = ["red", "blue", "plum", "brown", "amber", "rose", "indigo", "teal", "green"];
const CAT_PAIRS: Pair[] = PIGMENTS.flatMap((p): Pair[] => [
  [`cat-${p}`, `cat-${p}-wash`, 3, "category glyph on its tile"],
  [`cat-${p}`, "paper", 3, "category bar in Thống kê"],
]);

describe.each(["light", "dark"] as Theme[])("%s band and category pairs meet WCAG AA", (theme) => {
  const t = TOKENS[theme];
  it.each([...BAND_PAIRS, ...CAT_PAIRS])("%s on %s ≥ %s (%s)", (fg, bg, min) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe("globals.css mirrors TOKENS", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
  it.each([
    ["light", ":root"],
    ["dark", '[data-theme="dark"]'],
  ] as [Theme, string][])("%s values are the ones in %s", (theme, selector) => {
    const b = block(selector);
    for (const [k, v] of Object.entries(TOKENS[theme])) expect(b).toContain(`--${k}: ${v};`);
  });
});
