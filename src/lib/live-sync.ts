/** Aria-label of the entry bar input (src/components/EntryBar.tsx). */
export const ENTRY_INPUT_SELECTOR = 'input[aria-label="Ghi một khoản"]';

export const DEBOUNCE_MS = 300;
export const POLL_MS = 1000;
export const THROTTLE_MS = 3000;
export const HIDDEN_MIN_MS = 10_000;

/**
 * True when a refresh now could destroy work in progress: an open modal dialog, a focused
 * text control or contenteditable, or text typed in the entry bar.
 */
export function isBusy(doc: Document): boolean {
  if (doc.querySelector("dialog[open]")) return true;
  const active = doc.activeElement as HTMLElement | null;
  if (active && active !== doc.body) {
    const tag = active.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active.isContentEditable) return true;
  }
  const entry = doc.querySelector<HTMLInputElement>(ENTRY_INPUT_SELECTOR);
  return !!entry && entry.value.trim() !== "";
}

export function shouldRefreshNow(doc: Document): boolean {
  return !isBusy(doc);
}

/** Visibility fallback: refresh after the tab was hidden for longer than HIDDEN_MIN_MS. */
export function shouldRefreshOnVisible(hiddenSince: number | null, now: number): boolean {
  return hiddenSince !== null && now - hiddenSince > HIDDEN_MIN_MS;
}

export type SyncController = {
  /** A realtime event arrived: debounce, then refresh when not busy. */
  notify(): void;
  /** Fallback (visible/online/reconnect): no debounce, same busy and throttle rules. */
  request(): void;
  dispose(): void;
};

/**
 * Coalesces change signals into at most one refresh: debounced, never while busy (marks dirty and
 * polls cheaply until free), and at most one refresh per `throttleMs`.
 */
export function createSyncController(opts: {
  refresh: () => void;
  isBusy: () => boolean;
  now?: () => number;
  debounceMs?: number;
  pollMs?: number;
  throttleMs?: number;
}): SyncController {
  const now = opts.now ?? Date.now;
  const debounceMs = opts.debounceMs ?? DEBOUNCE_MS;
  const pollMs = opts.pollMs ?? POLL_MS;
  const throttleMs = opts.throttleMs ?? THROTTLE_MS;
  let dirty = false;
  let disposed = false;
  let lastRefresh = -Infinity;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let waitTimer: ReturnType<typeof setTimeout> | undefined;

  function attempt() {
    clearTimeout(waitTimer);
    waitTimer = undefined;
    if (disposed || !dirty) return;
    if (opts.isBusy()) {
      waitTimer = setTimeout(attempt, pollMs);
      return;
    }
    const wait = lastRefresh + throttleMs - now();
    if (wait > 0) {
      waitTimer = setTimeout(attempt, wait);
      return;
    }
    dirty = false;
    lastRefresh = now();
    opts.refresh();
  }

  return {
    notify() {
      if (disposed) return;
      dirty = true;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(attempt, debounceMs);
    },
    request() {
      if (disposed) return;
      dirty = true;
      attempt();
    },
    dispose() {
      disposed = true;
      clearTimeout(debounceTimer);
      clearTimeout(waitTimer);
    },
  };
}
