// Integration test for scripts/migrate.mjs against the LOCAL Supabase stack only.
//   npx supabase start && npm run test:migrate
// Skips (exit 0) when the local database is not reachable. It WIPES the local `public` schema, so it
// refuses any URL that is not 127.0.0.1/localhost. Run `npx supabase db reset` afterwards to restore.
import { spawn } from "node:child_process";
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const migDir = path.join(root, "supabase", "migrations");
const URL_ = process.env.LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(URL_)) {
  console.error("refusing: LOCAL_DB_URL must point at 127.0.0.1/localhost");
  process.exit(2);
}

const db = new pg.Client({ connectionString: URL_ });
try {
  await db.connect();
} catch {
  console.log("local database not reachable: integration test skipped");
  process.exit(0);
}

const names = (await readdir(migDir)).filter((f) => f.endsWith(".sql")).sort();
let failures = 0;
const check = (label, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : "  " + extra}`);
  if (!ok) failures++;
};

function run({ env = {}, args = [] } = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(root, "scripts", "migrate.mjs"), ...args], {
      env: { PATH: process.env.PATH, SUPABASE_DB_URL: URL_, ...env },
    });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ code, out }));
  });
}

async function wipe() {
  await db.query(`
    drop schema if exists public cascade;
    create schema public;
    grant usage on schema public to postgres, anon, authenticated, service_role;
    grant all on schema public to postgres, service_role;
    alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
    drop policy if exists "own folder: select" on storage.objects;
    drop policy if exists "own folder: insert" on storage.objects;
    drop policy if exists "own folder: update" on storage.objects;
    drop policy if exists "own folder: delete" on storage.objects;`);
}
const recorded = async () =>
  (await db.query("select name from public.app_migrations order by name")).rows.map((r) => r.name);
const tableExists = async (t) => (await db.query("select to_regclass($1) as t", [t])).rows[0].t !== null;

async function applyByHand(upTo) {
  for (const n of names.filter((f) => f.slice(0, 4) <= upTo)) await db.query(await readFile(path.join(migDir, n), "utf8"));
}

try {
  // (a) fresh database
  await wipe();
  let r = await run();
  check("a. fresh DB applies all and records them", r.code === 0 && (await recorded()).join() === names.join(), r.out);
  check("a. app_migrations is closed to the API", !(await db.query(
    "select has_table_privilege('anon','public.app_migrations','select') or has_table_privilege('authenticated','public.app_migrations','select') as x")).rows[0].x &&
    (await db.query("select relrowsecurity from pg_class where oid='public.app_migrations'::regclass")).rows[0].relrowsecurity);

  // (d) re-run is a no-op
  r = await run();
  check("d. re-run is a no-op", r.code === 0 && /up to date/.test(r.out) && !/applied:/.test(r.out), r.out);

  // (b)+(c) hand-migrated DB (0001-0006), no app_migrations
  await wipe();
  await applyByHand("0006");
  r = await run({ args: ["--dry-run"], env: { MIGRATE_BASELINE: "0006" } });
  check("h. dry-run lists work and changes nothing", r.code === 0 && /would apply: 0007/.test(r.out) && !(await tableExists("public.app_migrations")) && !(await tableExists("public.wallets")), r.out);
  r = await run();
  check("c. populated DB without baseline refuses", r.code === 1 && /MIGRATE_BASELINE/.test(r.out) && !(await tableExists("public.wallets")), r.out);
  r = await run({ env: { MIGRATE_BASELINE: "0006" } });
  check("b. baseline 0006 applies only 0007+", r.code === 0 && (r.out.match(/^applied:/gm) ?? []).length === names.length - 6 && /applied: 0007/.test(r.out) && (await recorded()).length === names.length, r.out);

  // (e) failing migration rolls back
  const tmp = await mkdtemp(path.join(os.tmpdir(), "mig-"));
  await cp(migDir, tmp, { recursive: true });
  await writeFile(path.join(tmp, "9998_ok.sql"), "create table public.mig_ok (id int);\n");
  await writeFile(path.join(tmp, "9999_bad.sql"), "create table public.mig_half (id int);\nselect 1/0;\n");
  r = await run({ env: { MIGRATIONS_DIR: tmp } });
  const rec = await recorded();
  check("e. failing migration exits 1, names the file, rolls back", r.code === 1 && /9999_bad/.test(r.out) && !(await tableExists("public.mig_half")) && rec.includes("9998_ok.sql") && !rec.includes("9999_bad.sql"), r.out);
  await rm(tmp, { recursive: true, force: true });

  // (f) preview / unconfigured skip without connecting
  r = await run({ env: { VERCEL_ENV: "preview", SUPABASE_DB_URL: "postgresql://u:secret@203.0.113.1:5432/x" } });
  check("f. VERCEL_ENV=preview skips", r.code === 0 && /migrations skipped/.test(r.out), r.out);
  r = await run({ env: { SUPABASE_DB_URL: "" } });
  check("f. no URL skips", r.code === 0 && /migrations skipped/.test(r.out), r.out);

  // redaction
  r = await run({ env: { SUPABASE_DB_URL: "postgresql://postgres:hunter2pw@127.0.0.1:54322/postgres" } });
  check("redaction: wrong password fails without printing it", r.code === 1 && !r.out.includes("hunter2pw") && !r.out.includes("postgresql://"), r.out);

  // (g) concurrency
  await wipe();
  const [x, y] = await Promise.all([run(), run()]);
  const applied = ((x.out + y.out).match(/^applied:/gm) ?? []).length;
  check("g. concurrent runs serialise (each migration applied exactly once)", x.code === 0 && y.code === 0 && applied === names.length && (await recorded()).length === names.length, x.out + y.out);
} finally {
  await db.end();
}
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
