// Pure helpers for scripts/migrate.mjs (no I/O, unit-tested in migrate-lib.test.mjs).

/** Migration file names look like 0007_wallets.sql. Returns them sorted by name. */
export function listMigrations(fileNames) {
  return fileNames.filter((f) => /^\d+_.+\.sql$/.test(f)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The numeric prefix of a migration name, "0007_wallets.sql" -> "0007". */
export function prefixOf(name) {
  const m = /^(\d+)_/.exec(name);
  return m ? m[1] : null;
}

/** True when the migration's number is <= the baseline number ("0006" or "6"). */
export function isWithinBaseline(name, baseline) {
  const p = prefixOf(name);
  if (p === null) return false;
  return Number(p) <= Number(baseline);
}

export function validateBaseline(baseline) {
  if (baseline === undefined || baseline === "") return null;
  if (!/^\d+$/.test(baseline)) {
    throw new Error(`MIGRATE_BASELINE must be a migration number such as 0006, got "${baseline}"`);
  }
  return baseline;
}

/**
 * Decide what to do. `applied` = names already recorded in app_migrations.
 * Returns { baselined: string[], toRun: string[] } or throws a clear error.
 */
export function planMigrations({ files, applied, baseline, hasTransactionsTable }) {
  const all = listMigrations(files);
  const done = new Set(applied);
  const base = validateBaseline(baseline);
  if (done.size === 0) {
    if (base !== null) {
      const baselined = all.filter((f) => isWithinBaseline(f, base));
      return { baselined, toRun: all.filter((f) => !baselined.includes(f)) };
    }
    if (hasTransactionsTable) {
      throw new Error(
        "app_migrations is empty but the database already has public.transactions (it was migrated by hand). " +
          "Set MIGRATE_BASELINE to the number of the last migration already applied (for example 0006), " +
          "so old migrations are marked as applied instead of being run again.",
      );
    }
  }
  return { baselined: [], toRun: all.filter((f) => !done.has(f)) };
}

/** Remove connection strings and the password from any text before it is printed. */
export function redact(text, dbUrl) {
  let out = String(text);
  if (dbUrl) {
    out = out.split(dbUrl).join("[redacted-url]");
    try {
      const u = new URL(dbUrl);
      for (const secret of [u.password, decodeURIComponent(u.password)]) {
        if (secret) out = out.split(secret).join("[redacted]");
      }
    } catch {
      /* not a parseable URL: the raw string was already replaced above */
    }
  }
  return out.replace(/postgres(?:ql)?:\/\/[^\s'"]+/g, "[redacted-url]");
}

/** Decide whether to run at all. Returns a skip reason, or null to run. */
export function skipReason(env) {
  if (!env.SUPABASE_DB_URL) return "SUPABASE_DB_URL is not set";
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") {
    return `VERCEL_ENV=${env.VERCEL_ENV} (only production deployments migrate)`;
  }
  return null;
}

/** pg ssl option: relax certificate checks only for Supabase hosts (pooler uses its own CA chain). */
export function sslOptionFor(dbUrl) {
  let host = "";
  try {
    host = new URL(dbUrl).hostname;
  } catch {
    return undefined;
  }
  if (/\.supabase\.(com|co)$/.test(host)) return { rejectUnauthorized: false };
  return undefined;
}
