// @vitest-environment node
import { existsSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { describe, expect, it } from "vitest";

const H = 844;
const TREE_TOP = 0.55 * H;
const dir = path.join(process.cwd(), "public/scenes");

function treeGroups(svg: string): string[] {
  // tree groups are flat (no nested <g>), so a lazy match to the first </g> is the whole group
  return [...svg.matchAll(/<g data-layer="trees"[^>]*>([\s\S]*?)<\/g>/g)].map((m) => m[1]);
}

function minY(group: string): number {
  let min = Infinity;
  for (const m of group.matchAll(/<(\w+)\s([^>]*?)\/?>/g)) {
    const [, tag, attrs] = m;
    const num = (k: string) => {
      const v = attrs.match(new RegExp(`(?:^|\\s)${k}="(-?[\\d.]+)"`));
      return v ? Number(v[1]) : null;
    };
    if (tag === "circle") {
      min = Math.min(min, num("cy")! - num("r")!);
    } else if (tag === "rect") {
      min = Math.min(min, num("y")!);
    } else if (tag === "path") {
      const d = attrs.match(/(?:^|\s)d="([^"]+)"/)![1];
      const nums = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      // every path in tree groups uses absolute M/L/Q pairs only
      for (let i = 1; i < nums.length; i += 2) min = Math.min(min, nums[i]);
    }
  }
  return min;
}

describe.each(["day", "night"])("%s scene", (name) => {
  const file = path.join(dir, `${name}.svg`);

  it("exists and fits the 60 KB gzip budget", () => {
    expect(existsSync(file)).toBe(true);
    expect(gzipSync(readFileSync(file)).length).toBeLessThanOrEqual(60 * 1024);
  });

  it("is a 390x844 svg anchored bottom-center", () => {
    const svg = readFileSync(file, "utf8");
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 390 844"/);
    expect(svg).toContain('preserveAspectRatio="xMidYMax slice"');
  });

  it("keeps the upper 55% free of trees", () => {
    const groups = treeGroups(readFileSync(file, "utf8"));
    expect(groups.length).toBeGreaterThanOrEqual(4);
    for (const g of groups) expect(minY(g)).toBeGreaterThanOrEqual(TREE_TOP);
  });
});

describe.each(["day", "night"])("%s illustrated background", (name) => {
  const file = path.join(dir, `${name}.webp`);
  it("exists and is at most 120 KB", () => {
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(120 * 1024);
  });
  it("is a 576x1024 webp", () => {
    const b = readFileSync(file);
    expect(b.subarray(0, 4).toString()).toBe("RIFF");
    expect(b.subarray(8, 12).toString()).toBe("WEBP");
    // lossy VP8 chunk: 14-bit width/height at byte 26/28
    expect(b.subarray(12, 16).toString()).toBe("VP8 ");
    expect(b.readUInt16LE(26) & 0x3fff).toBe(576);
    expect(b.readUInt16LE(28) & 0x3fff).toBe(1024);
  });
});

it("night has a moon, stars and fireflies; day has none of the stars", () => {
  const night = readFileSync(path.join(dir, "night.svg"), "utf8");
  const day = readFileSync(path.join(dir, "day.svg"), "utf8");
  expect(night).toContain('id="moon"');
  expect(night).toContain('data-layer="stars"');
  expect(night).toContain('data-layer="fireflies"');
  expect(day).not.toContain('data-layer="stars"');
});

it("sun, moon and clouds stay out of the hero band (y 90-330, x < 300)", () => {
  for (const name of ["day", "night"]) {
    const svg = readFileSync(path.join(dir, `${name}.svg`), "utf8");
    for (const m of svg.matchAll(/<g data-layer="(?:sky-body|clouds)"[^>]*>([\s\S]*?)<\/g>/g)) {
      for (const c of m[1].matchAll(/<(?:circle|ellipse)\s[^>]*?\bcx="(-?[\d.]+)"[^>]*?\bcy="(-?[\d.]+)"/g)) {
        const [x, y] = [Number(c[1]), Number(c[2])];
        expect(x >= 300 || y < 90 || y > 330, `${name} ${x},${y}`).toBe(true);
      }
    }
  }
});
