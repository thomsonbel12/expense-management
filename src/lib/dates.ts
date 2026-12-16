const MS_PER_DAY = 86_400_000;

/** Parse an ISO `YYYY-MM-DD` string as a UTC-midnight timestamp. */
function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const vnFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date (YYYY-MM-DD) in Asia/Ho_Chi_Minh. */
export function todayVN(now: Date = new Date()): string {
  return vnFormatter.format(now);
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY);
}

export function addDays(date: string, n: number): string {
  return fromUtc(toUtc(date) + n * MS_PER_DAY);
}

export function lastDayOfMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const MONTH_PARAM = /^(19|20)\d\d-(0[1-9]|1[0-2])$/;
const DAY_PARAM = /^\d{4}-\d{2}-(\d{2})$/;

/** A `?m=` value if it is a month between 1900 and 2099, else `fallback`. */
export function monthParam(m: string | undefined, fallback: string): string {
  return m && MONTH_PARAM.test(m) ? m : fallback;
}

/** A `?d=` value if it is a real day of `month`, else null. */
export function dayParam(d: string | undefined, month: string): string | null {
  const day = d?.match(DAY_PARAM)?.[1];
  if (!d || !day || monthOf(d) !== month) return null;
  return Number(day) >= 1 && Number(day) <= lastDayOfMonth(month) ? d : null;
}
