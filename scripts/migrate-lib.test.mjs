import { describe, expect, it } from "vitest";
import {
  isWithinBaseline,
  listMigrations,
  planMigrations,
  redact,
  skipReason,
  sslOptionFor,
  validateBaseline,
} from "./migrate-lib.mjs";

const files = ["0002_b.sql", "README.md", "0010_j.sql", "0001_a.sql", "0007_c.sql"];

describe("listMigrations", () => {
  it("keeps only .sql migrations, in filename order", () => {
    expect(listMigrations(files)).toEqual(["0001_a.sql", "0002_b.sql", "0007_c.sql", "0010_j.sql"]);
  });
});

describe("baseline", () => {
  it("compares numerically", () => {
    expect(isWithinBaseline("0006_x.sql", "0006")).toBe(true);
    expect(isWithinBaseline("0007_x.sql", "0006")).toBe(false);
    expect(isWithinBaseline("0007_x.sql", "7")).toBe(true);
  });
  it("rejects junk", () => {
    expect(() => validateBaseline("abc")).toThrow(/MIGRATE_BASELINE/);
    expect(validateBaseline("")).toBeNull();
    expect(validateBaseline(undefined)).toBeNull();
  });
});

describe("planMigrations", () => {
  it("runs everything on a brand-new database", () => {
    const p = planMigrations({ files, applied: [], hasTransactionsTable: false });
    expect(p).toEqual({ baselined: [], toRun: ["0001_a.sql", "0002_b.sql", "0007_c.sql", "0010_j.sql"] });
  });
  it("baselines then runs the rest", () => {
    const p = planMigrations({ files, applied: [], baseline: "0002", hasTransactionsTable: true });
    expect(p.baselined).toEqual(["0001_a.sql", "0002_b.sql"]);
    expect(p.toRun).toEqual(["0007_c.sql", "0010_j.sql"]);
  });
  it("refuses a populated database without a baseline", () => {
    expect(() => planMigrations({ files, applied: [], hasTransactionsTable: true })).toThrow(/MIGRATE_BASELINE/);
  });
  it("ignores the baseline once migrations are recorded, and only runs the unrecorded", () => {
    const p = planMigrations({ files, applied: ["0001_a.sql", "0002_b.sql"], baseline: "0010", hasTransactionsTable: true });
    expect(p).toEqual({ baselined: [], toRun: ["0007_c.sql", "0010_j.sql"] });
  });
  it("is a no-op when everything is recorded", () => {
    const all = listMigrations(files);
    expect(planMigrations({ files, applied: all, hasTransactionsTable: true }).toRun).toEqual([]);
  });
});

describe("redact", () => {
  const url = "postgresql://postgres.abc:p%40ss:w0rd@aws-0.pooler.supabase.com:5432/postgres";
  it("hides the URL and the password", () => {
    const out = redact(`connect failed for ${url}; password p@ss:w0rd rejected`, url);
    expect(out).not.toContain("w0rd");
    expect(out).not.toContain("pooler.supabase.com");
  });
  it("hides any other connection string", () => {
    expect(redact("x postgres://u:pw@h/db y")).toBe("x [redacted-url] y");
  });
});

describe("skipReason", () => {
  it("skips without a URL", () => expect(skipReason({})).toMatch(/not set/));
  it("skips on preview and development", () => {
    expect(skipReason({ SUPABASE_DB_URL: "x", VERCEL_ENV: "preview" })).toMatch(/preview/);
    expect(skipReason({ SUPABASE_DB_URL: "x", VERCEL_ENV: "development" })).toMatch(/development/);
  });
  it("runs in production and outside Vercel", () => {
    expect(skipReason({ SUPABASE_DB_URL: "x", VERCEL_ENV: "production" })).toBeNull();
    expect(skipReason({ SUPABASE_DB_URL: "x" })).toBeNull();
  });
});

describe("sslOptionFor", () => {
  it("relaxes verification only for supabase hosts", () => {
    expect(sslOptionFor("postgresql://u:p@aws-0.pooler.supabase.com:5432/postgres")).toEqual({ rejectUnauthorized: false });
    expect(sslOptionFor("postgresql://u:p@db.x.supabase.co:5432/postgres")).toEqual({ rejectUnauthorized: false });
    expect(sslOptionFor("postgresql://u:p@127.0.0.1:54322/postgres")).toBeUndefined();
    expect(sslOptionFor("postgresql://u:p@evilsupabase.com/postgres")).toBeUndefined();
  });
});
