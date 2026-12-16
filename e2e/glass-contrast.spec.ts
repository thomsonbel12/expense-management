import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

// Real-pixel check of .glass-list over the real art, in Chromium: every text token at 13/15/17px, both
// themes, 5 vertical offsets. Each panel is rendered twice, with the text and with color:transparent; the
// difference marks the glyph strokes, and the 1-3px ring around them (backdrop, halo included) is what the
// eye compares the glyph to. Asserts the local (5x5 mean) contrast, with .15 headroom over 4.5.
const DPR = 2;
const SIZES = [13, 15, 17];
const TOKENS = ["text", "muted", "tim-text", "vao", "ra-warn", "no"] as const;
const SAMPLE: Record<(typeof TOKENS)[number], string> = { text: "35.000đ", muted: "Hôm nay", "tim-text": "Xem", vao: "+5tr", "ra-warn": "-120k", no: "Nợ" };
const OFFSETS = [0, 10, 20, 30, 40];

const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

async function decode(png: Buffer): Promise<{ width: number; data: Buffer }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, data };
}

async function render(page: Page, offset: number, transparent: boolean): Promise<Buffer> {
  await page.evaluate(
    ({ offset, transparent, sizes, tokens, sample }) => {
      document.getElementById("t6")?.remove();
      const host = document.createElement("div");
      host.id = "t6";
      host.style.cssText = "position:fixed;inset:0;z-index:50";
      for (let i = 0; i < 14; i++) {
        const p = document.createElement("div");
        p.className = "glass-list";
        p.style.cssText = `position:absolute;left:8px;width:374px;height:46px;border-radius:20px;top:${4 + offset + i * 52}px;display:flex;align-items:center;gap:8px;padding:0 14px;box-sizing:border-box;font-weight:500;font-size:${sizes[i % 3]}px`;
        for (const t of tokens) {
          const s = document.createElement("span");
          s.dataset.t = t;
          s.textContent = sample[t as keyof typeof sample];
          s.style.cssText = `white-space:nowrap;color:${transparent ? "transparent" : `var(--${t})`}`;
          p.appendChild(s);
        }
        host.appendChild(p);
      }
      document.body.appendChild(host);
    },
    { offset, transparent, sizes: SIZES, tokens: [...TOKENS], sample: SAMPLE },
  );
  await page.waitForTimeout(400);
  return page.screenshot();
}

for (const theme of ["light", "dark"] as const) {
  test(`glass-list text keeps 4.65:1 over the real art (${theme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR, locale: "vi-VN" });
    const page = await ctx.newPage();
    await page.addInitScript((t) => localStorage.setItem("vhy-theme", t), theme);
    await page.goto("/login");
    // only the scene stays visible behind the panels
    await page.evaluate(() => {
      for (const el of Array.from(document.body.children)) {
        if (!(el instanceof HTMLElement) || el.querySelector(".scene-img")) continue;
        if (el.tagName !== "SCRIPT") el.style.visibility = "hidden";
      }
    });
    const colors = await page.evaluate((tokens) => {
      const cs = getComputedStyle(document.documentElement);
      return Object.fromEntries(tokens.map((t) => [t, cs.getPropertyValue(`--${t}`).trim()]));
    }, [...TOKENS]);
    const worst: Record<string, number> = {};
    const where: Record<string, string> = {};
    for (const offset of OFFSETS) {
      const A = await decode(await render(page, offset, false));
      const boxes = await page.evaluate(() =>
        Array.from(document.querySelectorAll("#t6 span")).map((e) => {
          const r = e.getBoundingClientRect();
          return { t: (e as HTMLElement).dataset.t!, x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      const B = await decode(await render(page, offset, true));
      const W = A.width;
      boxes.forEach((b, i) => {
        const size = SIZES[Math.floor(i / TOKENS.length) % 3];
        const fg = colors[b.t].replace("#", "");
        const fl = lum(parseInt(fg.slice(0, 2), 16), parseInt(fg.slice(2, 4), 16), parseInt(fg.slice(4, 6), 16));
        const x0 = Math.floor((b.x - 4) * DPR), x1 = Math.ceil((b.x + b.w + 4) * DPR);
        const y0 = Math.floor((b.y - 3) * DPR), y1 = Math.ceil((b.y + b.h + 3) * DPR);
        const w = x1 - x0, h = y1 - y0;
        const core = new Uint8Array(w * h);
        const L = new Float32Array(w * h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const k = ((y0 + y) * W + x0 + x) * 4;
            core[y * w + x] = Math.abs(A.data[k] - B.data[k]) + Math.abs(A.data[k + 1] - B.data[k + 1]) + Math.abs(A.data[k + 2] - B.data[k + 2]) > 150 ? 1 : 0;
            L[y * w + x] = lum(B.data[k], B.data[k + 1], B.data[k + 2]);
          }
        const near = (r: number) => {
          const out = new Uint8Array(w * h);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
              if (core[y * w + x])
                for (let dy = -r; dy <= r; dy++)
                  for (let dx = -r; dx <= r; dx++) {
                    const yy = y + dy, xx = x + dx;
                    if (yy >= 0 && yy < h && xx >= 0 && xx < w) out[yy * w + xx] = 1;
                  }
          return out;
        };
        const d1 = near(DPR), d3 = near(3 * DPR);
        const m = Math.floor((5 * DPR) / 2);
        let min = Infinity;
        for (let y = m; y < h - m; y++)
          for (let x = m; x < w - m; x++) {
            if (!d3[y * w + x] || d1[y * w + x]) continue;
            let sum = 0;
            for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) sum += L[(y + dy) * w + x + dx];
            const bg = sum / ((2 * m + 1) ** 2);
            min = Math.min(min, (Math.max(fl, bg) + 0.05) / (Math.min(fl, bg) + 0.05));
          }
        if (min === Infinity) return;
        const key = `${b.t} ${size}px`;
        if (min < (worst[key] ?? Infinity)) { worst[key] = min; where[key] = `row ${Math.floor(i / TOKENS.length)} offset ${offset}`; }
      });
    }
    const bad = Object.entries(worst).filter(([, v]) => v < 4.65);
    console.log(theme, Object.entries(worst).map(([k, v]) => `${k}:${v.toFixed(2)}`).join(" "));
    expect(Object.keys(worst).length).toBe(TOKENS.length * SIZES.length);
    expect(bad, JSON.stringify(bad.map(([k, v]) => [k, v, where[k]]))).toEqual([]);
    await ctx.close();
  });
}
