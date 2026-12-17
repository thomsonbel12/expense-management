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
const TEXTUAL_INPUT_TYPES = new Set([
  "text", "search", "email", "tel", "url", "password", "number",
  "date", "datetime-local", "month", "time", "week",
]);

export function isBusy(doc: Document): boolean {
  if (doc.querySelector("dialog[open]")) return true;
  // the entry bar is decided by its text, not by focus: an empty focused bar loses nothing
  const entry = doc.querySelector<HTMLInputElement>(ENTRY_INPUT_SELECTOR);
  if (entry && entry.value.trim() !== "") return true;
  const active = doc.activeElement as HTMLElement | null;
  if (!active || active === doc.body || active === entry) return false;
  const tag = active.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT" || active.isContentEditable) return true;
  if (tag === "INPUT") {
    return TEXTUAL_INPUT_TYPES.has(((active as HTMLInputElement).type || "text").toLowerCase());
  }
  return false;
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
  /** `coalesce`: skip if a refresh already ran within the throttle window (e.g. visibility + resubscribe). */
  request(opts?: { coalesce?: boolean }): void;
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
    request(o) {
      if (disposed) return;
      if (o?.coalesce && now() - lastRefresh < throttleMs) return;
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

/**
 * Ties the controller to tab visibility. While hidden, events and reconnects are remembered
 * (`missed`) instead of refreshing; on return one refresh runs if anything was missed or the tab
 * was hidden longer than HIDDEN_MIN_MS (still through the busy/throttle/coalesce rules).
 */
export function createVisibilityGate(opts: {
  controller: SyncController;
  isHidden: () => boolean;
  now?: () => number;
}) {
  const now = opts.now ?? Date.now;
  let hiddenSince: number | null = null;
  let missed = false;
  return {
    /** a realtime event */
    event() {
      if (opts.isHidden()) missed = true;
      else opts.controller.notify();
    },
    /** channel re-SUBSCRIBED after the first connect */
    reconnect() {
      if (opts.isHidden()) missed = true;
      else opts.controller.request({ coalesce: true });
    },
    /** browser `online` */
    online() {
      if (opts.isHidden()) missed = true;
      else opts.controller.request();
    },
    visibilityChange() {
      if (opts.isHidden()) {
        if (hiddenSince === null) hiddenSince = now();
        return;
      }
      const stale = shouldRefreshOnVisible(hiddenSince, now());
      const wasMissed = missed;
      hiddenSince = null;
      missed = false;
      if (wasMissed || stale) opts.controller.request();
    },
  };
}

export type ChannelHandle = { close: () => void };

/**
 * A side channel that may fail without anyone noticing: opened through `open`, and when it errors,
 * times out or closes on its own it is closed and tried again with a growing delay, giving up
 * quietly after `maxTries` failed attempts. A success resets the count. Nothing here reports an error
 * or touches any other channel (used for the wallet tables, which may not be published yet).
 */
export function createQuietChannel(opts: {
  open: (onStatus: (status: string) => void) => ChannelHandle;
  onSubscribed?: (info: { reconnect: boolean }) => void;
  maxTries?: number;
  baseMs?: number;
}) {
  const maxTries = opts.maxTries ?? 3;
  const baseMs = opts.baseMs ?? 5000;
  let failures = 0;
  let everSubscribed = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: ChannelHandle | null = null;

  function start() {
    if (disposed) return;
    let dead = false;
    const handle = opts.open((status) => {
      if (dead || disposed) return;
      if (status === "SUBSCRIBED") {
        failures = 0;
        const reconnect = everSubscribed;
        everSubscribed = true;
        opts.onSubscribed?.({ reconnect });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        dead = true;
        try {
          handle?.close();
        } catch {
          // already gone
        }
        current = null;
        if (++failures > maxTries) return; // give up, silently
        timer = setTimeout(start, baseMs * 2 ** (failures - 1));
      }
    });
    current = handle;
  }

  return {
    start,
    dispose() {
      disposed = true;
      clearTimeout(timer);
      try {
        current?.close();
      } catch {
        // already gone
      }
    },
  };
}
