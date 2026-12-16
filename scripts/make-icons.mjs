// Regenerates public/icons/* (solid brand square with "₫"). Run: node scripts/make-icons.mjs
import sharp from "sharp";

const svg = (n) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><rect width="${n}" height="${n}" fill="#047857"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="${n * 0.6}" fill="#fff">₫</text></svg>`);
for (const [name, n] of [["icon-192", 192], ["icon-512", 512], ["apple-touch-icon", 180]]) {
  await sharp(svg(n)).png().toFile(`public/icons/${name}.png`);
}
