// Applies supabase/migrations/*.sql to the hosted database during a production build.
// See README "Tự chạy migration khi deploy". Run `node scripts/migrate.mjs --dry-run` to preview.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { planMigrations, redact, skipReason, sslOptionFor } from "./migrate-lib.mjs";

const dir = process.env.MIGRATIONS_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
const dryRun = process.argv.includes("--dry-run");
const dbUrl = process.env.SUPABASE_DB_URL;
const LOCK_KEY = 7_340_001; // arbitrary constant for pg_advisory_lock

const skip = skipReason(process.env);
if (skip) {
  console.log(`migrations skipped: ${skip}`);
  process.exit(0);
}

const client = new pg.Client({ connectionString: dbUrl, ssl: sslOptionFor(dbUrl) });
let current = "connecting";
let exitCode = 0;
try {
  await client.connect();
  current = "locking";
  await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);

  const files = await readdir(dir);
  const exists = await client.query("select to_regclass('public.app_migrations') as t");
  let applied = [];
  if (exists.rows[0].t) {
    applied = (await client.query("select name from public.app_migrations")).rows.map((r) => r.name);
  }
  const hasTx = (await client.query("select to_regclass('public.transactions') as t")).rows[0].t !== null;
  const plan = planMigrations({ files, applied, baseline: process.env.MIGRATE_BASELINE, hasTransactionsTable: hasTx });

  if (dryRun) {
    for (const n of plan.baselined) console.log(`would mark as applied (baseline): ${n}`);
    for (const n of plan.toRun) console.log(`would apply: ${n}`);
    console.log(`dry run: ${plan.baselined.length} baselined, ${plan.toRun.length} to apply, nothing changed`);
  } else {
    current = "creating app_migrations";
    await client.query(`
      create table if not exists public.app_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      );
      alter table public.app_migrations enable row level security;
      revoke all on public.app_migrations from anon, authenticated;`);
    for (const n of plan.baselined) {
      await client.query("insert into public.app_migrations (name) values ($1) on conflict do nothing", [n]);
      console.log(`baseline: marked ${n} as applied (not run)`);
    }
    for (const name of plan.toRun) {
      current = name;
      const sql = await readFile(path.join(dir, name), "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into public.app_migrations (name) values ($1)", [name]);
        await client.query("commit");
      } catch (err) {
        await client.query("rollback").catch(() => {});
        throw err;
      }
      console.log(`applied: ${name}`);
    }
    console.log(plan.toRun.length ? `migrations done: ${plan.toRun.length} applied` : "migrations: up to date");
  }
} catch (err) {
  console.error(`migration failed at ${current}: ${redact(err instanceof Error ? err.message : err, dbUrl)}`);
  exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
process.exit(exitCode);
