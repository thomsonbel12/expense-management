import { addDays } from "./dates";

/**
 * Days in a row with at least one entry, ending today, or yesterday while today has none yet
 * (the streak is still alive until the day is over). `dates` are YYYY-MM-DD, any order, repeats allowed.
 */
export function loggingStreak(dates: Iterable<string>, today: string): number {
  const logged = new Set(dates);
  let day = logged.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (logged.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}
