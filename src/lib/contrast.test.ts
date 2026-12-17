// @vitest-environment node
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { contrastRatio, filterBackdrop, over } from "./contrast";
import { TOKENS } from "./theme-tokens";
import type { Theme } from "./theme";

describe("contrast helpers", () => {
  it("computes ratios", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#1B2340", "#FFFFFF")).toBeGreaterThan(13);
  });
  it("applies saturate and brightness like the CSS filters", () => {
    expect(filterBackdrop("#808080", 1.5, 1)).toBe("#808080"); // greys do not change under saturate
    expect(filterBackdrop("#808080", 1, 0.5)).toBe("#404040");
    expect(filterBackdrop("#808080", 1, 3)).toBe("#FFFFFF"); // clamped
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(filterBackdrop("#B09581", 1.5, 1).slice(i, i + 2), 16));
    expect(r - b).toBeGreaterThan(0xb0 - 0x81); // more colorful
    expect(g).toBeGreaterThan(0);
  });
  it("composites rgba over a hex", () => {
    const got = over("rgba(255,255,255,.55)", "#000000");
    const want = [0x8c, 0x8c, 0x8c];
    const ch = [1, 3, 5].map((i) => parseInt(got.slice(i, i + 2), 16));
    ch.forEach((c, i) => expect(Math.abs(c - want[i])).toBeLessThanOrEqual(1));
  });
});

// The panel pairs are measured on the real art, not on a table of sampled colors: panelPixels() decodes
// public/scenes/*.webp (576x1024), blurs it like the backdrop does (8px css on .glass/.glass-list, 20px on
// .glass-strong; one art pixel is about .82 css px at 390x844), applies the exact CSS saturate() and
// brightness() to every pixel (not monotone for warm hues, so the extremes are taken AFTER filtering), then
// the translucent fill, then the sheen and glow at full strength everywhere (worst case), and returns the
// lightest and darkest luminance of the result. The text-shadow halo is NOT counted for any pair: it
// measured at only ~.1-.4 effective coverage, so it is a bonus, not a proof.
// Regions, in art pixels:
//   hero  = x 71-400, y 49-279     (title and amount, about y 40-230 of an 844px phone, left side)
//   mid   = x 120-456, y 360-720   (the open middle that glass cards sit on)
//   body  = x 0-576,  y 279-1024   (everything below the hero: lists, entry bar, nav, sheets)
// The hero is unblurred text straight on the art, so it keeps its sampled blurred/raw colors and the true
// min/max pixel (trueLightest/trueDarkest, a scan of every pixel of the region, not a percentile).
const REGIONS = { mid: [120, 360, 456, 720], body: [0, 279, 576, 1024] } as const;
const ART_PER_CSS_PX = 1 / 0.824;
const MIN_RATIO = 4.65; // 4.5 plus .15 headroom for what the model cannot see (subpixel text, rounding)
type Region = { lightest: string; darkest: string; rawLightest: string; rawDarkest: string };
type HeroRegion = Region & { trueLightest: string; trueDarkest: string };
const SCENE: Record<Theme, { hero: HeroRegion }> = {
  light: {
    hero: { lightest: "#F8FAF0", darkest: "#A8AA8A", rawLightest: "#F9FCF5", rawDarkest: "#A49481", trueLightest: "#FFFFFE", trueDarkest: "#4F3513" },
  },
  dark: {
    hero: { lightest: "#7D7262", darkest: "#141831", rawLightest: "#BCAC92", rawDarkest: "#131732", trueLightest: "#FFFDE8", trueDarkest: "#000004" },
  },
};
const ALL_TEXT = ["text", "muted", "tim-text", "vao", "ra-warn", "no"];
const HERO_WHERE: (keyof HeroRegion)[] = ["lightest", "darkest", "rawLightest", "rawDarkest", "trueLightest", "trueDarkest"];

function rgbaParts(c: string): [number, number, number, number] {
  const [r, g, b, a = 1] = c.match(/rgba?\(([^)]+)\)/)![1].split(",").map(parseFloat);
  return [r, g, b, a];
}
const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

const artCache = new Map<string, Promise<{ data: Buffer; width: number }>>();
function blurredArt(theme: Theme, sigmaCss: number) {
  const key = `${theme}-${sigmaCss}`;
  if (!artCache.has(key)) {
    const file = `public/scenes/${theme === "light" ? "day" : "night"}.webp`;
    artCache.set(
      key,
      sharp(file)
        .removeAlpha()
        .blur(sigmaCss * ART_PER_CSS_PX)
        .raw()
        .toBuffer({ resolveWithObject: true })
        .then((r) => ({ data: r.data, width: r.info.width })),
    );
  }
  return artCache.get(key)!;
}

/** Lightest and darkest luminance of a surface over every pixel of an art region: backdrop blur, saturate, brightness, fill, then extra layers. */
async function panelPixels(theme: Theme, region: keyof typeof REGIONS, key: string, blurCss: number, extra: string[] = []) {
  const t = TOKENS[theme];
  const { data, width } = await blurredArt(theme, blurCss);
  const [x0, y0, x1, y1] = REGIONS[region];
  const sat = parseFloat(t["glass-saturate"]);
  const bri = parseFloat(t["glass-brightness"]);
  const m = [
    [0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat],
    [0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat],
    [0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat],
  ];
  const layers = [t[key], t["glass-sheen-a"], t["glass-glow"], ...extra].map(rgbaParts);
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      let c = m.map((row) => Math.max(0, Math.min(255, Math.round((row[0] * r + row[1] * g + row[2] * b) * bri))));
      for (const [lr, lg, lb, la] of layers) c = [lr * la + c[0] * (1 - la), lg * la + c[1] * (1 - la), lb * la + c[2] * (1 - la)].map(Math.round);
      const l = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
      if (l < lo) lo = l;
      if (l > hi) hi = l;
    }
  }
  return { lo, hi };
}
/** Worst contrast of a #RRGGBB text color over a surface whose luminance spans [lo, hi]. */
function worstRatio(fgHex: string, { lo, hi }: { lo: number; hi: number }): number {
  const fg = lin(parseInt(fgHex.slice(1, 3), 16)) * 0.2126 + lin(parseInt(fgHex.slice(3, 5), 16)) * 0.7152 + lin(parseInt(fgHex.slice(5, 7), 16)) * 0.0722;
  if (fg >= lo && fg <= hi) return 1;
  const r = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return Math.min(r(fg, lo), r(fg, hi));
}

// glass (stat cards, text without money): the open middle only.
// glass-strong (nav, entry bar, sheets): text, muted and links anywhere below the hero.
// glass-list holds amounts and small status text, so it must pass for everything, anywhere below the hero.
const SURFACES: { key: string; tokens: string[]; region: keyof typeof REGIONS; blur: number }[] = [
  { key: "glass", tokens: ["text", "muted"], region: "mid", blur: 8 },
  { key: "glass-strong", tokens: ["text", "muted", "tim-text"], region: "body", blur: 20 },
  { key: "glass-list-bg", tokens: ALL_TEXT, region: "body", blur: 8 },
];

describe.each(["light", "dark"] as const)("%s theme contrast", (theme) => {
  const t = TOKENS[theme];
  for (const { key, tokens, region, blur } of SURFACES) {
    it.each(tokens)(`%s on ${key} over every filtered pixel of the ${region} art`, async (tok) => {
      expect(worstRatio(t[tok], await panelPixels(theme, region, key, blur))).toBeGreaterThanOrEqual(MIN_RATIO);
    });
  }
  it.each(["glass", "glass-strong", "glass-list-bg"])("%s is see-through (opacity at most .5)", (key) => {
    const alpha = parseFloat(t[key].match(/,\s*([\d.]+)\)$/)![1]);
    expect(alpha).toBeLessThanOrEqual(0.5);
  });
  // the hero title and amount sit straight on the art, under the hero scrim; nothing blurs them,
  // so they are checked against the true extremes
  for (const where of HERO_WHERE) {
    it(`text on the hero ${where} art under the scrim`, () => {
      expect(contrastRatio(t.text, over(t["hero-scrim"], SCENE[theme].hero[where]))).toBeGreaterThanOrEqual(4.5);
    });
    // the caption line, the back link and the login tagline get a chip behind them (.hero-chip)
    it.each(["muted", "tim-text"])(`%s on the hero chip over the hero ${where} art`, (tok) => {
      const chip = over(t["hero-chip"], over(t["hero-scrim"], SCENE[theme].hero[where]));
      expect(contrastRatio(t[tok], chip)).toBeGreaterThanOrEqual(4.5);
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
  it.each(["text", "muted", "tim-text"])("%s on an input fill over a sheet", async (tok) => {
    const sheet = await panelPixels(theme, "body", "glass-strong", 20, [t.field]);
    expect(worstRatio(t[tok], sheet)).toBeGreaterThanOrEqual(MIN_RATIO);
  });
  it("tim-text on a tim-soft fill (selected chip, stamp, notice)", () => {
    expect(contrastRatio(t["tim-text"], t["tim-soft"])).toBeGreaterThanOrEqual(4.5);
  });
  it("white text on a primary button fill uses on-tim", () => {
    expect(contrastRatio(t["on-tim"], t.tim)).toBeGreaterThanOrEqual(4.5);
  });
  // the accent gradient (active nav pill, primary buttons, theme picker, today in Lịch) carries on-tim text:
  // checked at both stops and at the middle of the sRGB blend
  it.each(["accent-a", "mid", "accent-b"])("on-tim text on the accent gradient at %s", (stop) => {
    const mid = (a: string, b: string) =>
      "#" + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, "0")).join("");
    const fill = stop === "mid" ? mid(t["accent-a"], t["accent-b"]) : t[stop];
    expect(contrastRatio(t["on-tim"], fill)).toBeGreaterThanOrEqual(4.5);
  });
  // accent lines and bars (sparkline, budget, category bars) are graphics: 3:1 on the glass-list panel
  it.each(["accent-line-a", "accent-line-b"])("%s reaches 3:1 as a graphic on the glass-list panel", async (tok) => {
    expect(worstRatio(t[tok], await panelPixels(theme, "body", "glass-list-bg", 8))).toBeGreaterThanOrEqual(3);
  });
  // the sticky day label in lists is a hero-chip over the list itself: the worst case behind it is a row's
  // text (either text colour at full strength) or the darkest/lightest filtered art under the panel
  it.each(["text", "muted"])("%s on the sticky day chip over list rows", async (tok) => {
    const panel = await panelPixels(theme, "body", "glass-list-bg", 8);
    const hex = (l: number) => {
      // grey with luminance l, enough for a luminance-only check
      const s = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
      const v = Math.round(Math.max(0, Math.min(1, s)) * 255).toString(16).padStart(2, "0");
      return `#${v}${v}${v}`;
    };
    for (const behind of [t.text, t.muted, t.vao, hex(panel.lo), hex(panel.hi)]) {
      expect(contrastRatio(t[tok], over(t["hero-chip"], behind))).toBeGreaterThanOrEqual(MIN_RATIO);
    }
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
