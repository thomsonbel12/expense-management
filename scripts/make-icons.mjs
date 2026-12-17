// Regenerates public/icons/* : the Ledger mark, a light Newsreader "đ" in bone over one vermilion rule
// on the night paper. Uses the font files of the last build, so run `npm run build` first, then:
//   node scripts/make-icons.mjs
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..");
const cssDir = resolve(root, ".next/static/css");
const cssFile = readdirSync(cssDir).find((f) => readFileSync(resolve(cssDir, f), "utf8").includes("--font-newsreader"));
if (!cssFile) throw new Error("No build CSS with Newsreader found: run `npm run build` first.");
const css = readFileSync(resolve(cssDir, cssFile), "utf8").replaceAll("/_next/static/media/", `file://${root}/.next/static/media/`);
const vars = [...new Set(css.match(/\.__variable_[a-z0-9]+/g))].map((c) => c.slice(1)).join(" ");

const html = `<!doctype html><html class="${vars}"><head><style>${css}
html,body{margin:0;background:#0c0c0b}
#i{width:512px;height:512px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0c0c0b}
#d{font-family:var(--font-newsreader);font-weight:300;font-variation-settings:"opsz" 72;font-size:330px;line-height:1;color:#ece8df}
#r{width:150px;height:12px;margin-top:-48px;background:#ff5b2e}
body::after{display:none}</style></head><body><div id="i"><div id="d">đ</div><div id="r"></div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
// a file page, so the file:// font URLs may load
const tmp = resolve(root, ".next/icon-src.html");
writeFileSync(tmp, html);
await page.goto(`file://${tmp}`);
await page.evaluate(() => document.fonts.ready);
const loaded = await page.evaluate(async () => (await document.fonts.load("300 330px Newsreader", "đ")).length);
if (!loaded) throw new Error("Newsreader did not load");
const png = await page.locator("#i").screenshot();
await browser.close();
rmSync(tmp);

for (const [name, n] of [["icon-512", 512], ["icon-192", 192], ["apple-touch-icon", 180]]) {
  await sharp(png).resize(n, n).png().toFile(resolve(root, `public/icons/${name}.png`));
}
