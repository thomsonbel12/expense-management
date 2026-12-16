function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colors. */
export function contrastRatio(fgHex: string, bgHex: string): number {
  const [a, b] = [luminance(fgHex), luminance(bgHex)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/** Alpha-composite an "rgba(r,g,b,a)" color over a #RRGGBB background, returning #RRGGBB. */
export function over(fgRgba: string, bgHex: string): string {
  const m = fgRgba.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`not rgba: ${fgRgba}`);
  const [r, g, b, a = 1] = m[1].split(",").map((s) => parseFloat(s));
  const bg = parseHex(bgHex);
  const out = [r, g, b].map((c, i) => Math.round(c * a + bg[i] * (1 - a)));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * What a backdrop-filter of `saturate(s) brightness(b)` does to one #RRGGBB color (the blur is
 * already inside the sampled "blurred" art colors). Mirrors the CSS filter functions, which work on
 * sRGB channels: the saturate matrix first, then brightness, both clamped to 0-255.
 */
export function filterBackdrop(hex: string, saturate: number, brightness: number): string {
  const [r, g, b] = parseHex(hex);
  const s = saturate;
  const rows = [
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ];
  const out = rows.map((m) => Math.max(0, Math.min(255, Math.round((m[0] * r + m[1] * g + m[2] * b) * brightness))));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
}
