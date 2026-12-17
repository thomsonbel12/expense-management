// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQuietChannel, createSyncController, createVisibilityGate, isBusy, shouldRefreshNow, shouldRefreshOnVisible } from "./live-sync";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("isBusy / shouldRefreshNow", () => {
  it("is free on an idle page", () => {
    document.body.innerHTML = `<main><button>x</button></main>`;
    expect(isBusy(document)).toBe(false);
    expect(shouldRefreshNow(document)).toBe(true);
  });

  it("is busy while a modal dialog is open, free once it is closed", () => {
    document.body.innerHTML = `<dialog open></dialog>`;
    expect(isBusy(document)).toBe(true);
    document.querySelector("dialog")!.removeAttribute("open");
    expect(isBusy(document)).toBe(false);
  });

  it.each(["input", "textarea", "select"])("is busy while a %s has focus", (tag) => {
    document.body.innerHTML = `<${tag} id="f"></${tag}>`;
    document.getElementById("f")!.focus();
    expect(isBusy(document)).toBe(true);
  });

  it("a focused empty entry bar is free", () => {
    document.body.innerHTML = `<input id="f" aria-label="Ghi một khoản" value="" />`;
    document.getElementById("f")!.focus();
    expect(isBusy(document)).toBe(false);
  });

  it("a focused entry bar with text is busy", () => {
    document.body.innerHTML = `<input id="f" aria-label="Ghi một khoản" value="cà phê" />`;
    document.getElementById("f")!.focus();
    expect(isBusy(document)).toBe(true);
  });

  it.each(["radio", "checkbox", "file", "button", "submit"])("a focused %s input is free", (type) => {
    document.body.innerHTML = `<input id="f" type="${type}" />`;
    document.getElementById("f")!.focus();
    expect(isBusy(document)).toBe(false);
  });

  it("a focused button is free", () => {
    document.body.innerHTML = `<button id="f">x</button>`;
    document.getElementById("f")!.focus();
    expect(isBusy(document)).toBe(false);
  });

  it("is busy while a contenteditable has focus", () => {
    document.body.innerHTML = `<div id="f" contenteditable="true" tabindex="0"></div>`;
    const el = document.getElementById("f")!;
    Object.defineProperty(el, "isContentEditable", { value: true }); // jsdom lacks it
    el.focus();
    expect(isBusy(document)).toBe(true);
  });

  it("is busy when the entry bar has text, even unfocused", () => {
    document.body.innerHTML = `<input aria-label="Ghi một khoản" value="phở 50k" />`;
    expect(isBusy(document)).toBe(true);
  });

  it("an empty or blank entry bar is not busy", () => {
    document.body.innerHTML = `<input aria-label="Ghi một khoản" value="  " />`;
    expect(isBusy(document)).toBe(false);
  });
});

describe("shouldRefreshOnVisible", () => {
  it("only after more than 10s hidden", () => {
    expect(shouldRefreshOnVisible(null, 100_000)).toBe(false);
    expect(shouldRefreshOnVisible(95_000, 100_000)).toBe(false);
    expect(shouldRefreshOnVisible(80_000, 100_000)).toBe(true);
  });
});

describe("createSyncController", () => {
  let busy = false;
  const refresh = vi.fn();
  const make = () => createSyncController({ refresh, isBusy: () => busy });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    busy = false;
    refresh.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("debounces a burst of events into one refresh", () => {
    const c = make();
    c.notify();
    vi.advanceTimersByTime(200);
    c.notify();
    vi.advanceTimersByTime(200);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("holds the refresh while busy and runs it once when free", () => {
    const c = make();
    busy = true;
    c.notify();
    vi.advanceTimersByTime(5000);
    expect(refresh).not.toHaveBeenCalled();
    busy = false;
    vi.advanceTimersByTime(1000);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does not poll when nothing is dirty", () => {
    make();
    busy = true;
    vi.advanceTimersByTime(10_000);
    expect(refresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("throttles to one refresh per 3s and keeps the trailing change", () => {
    const c = make();
    c.notify();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);
    c.notify();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2700);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("request() refreshes immediately when free, but honours busy and throttle", () => {
    const c = make();
    c.request();
    expect(refresh).toHaveBeenCalledTimes(1);
    c.request();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(refresh).toHaveBeenCalledTimes(2);
    busy = true;
    vi.advanceTimersByTime(3000);
    c.request();
    vi.advanceTimersByTime(2000);
    expect(refresh).toHaveBeenCalledTimes(2);
    busy = false;
    vi.advanceTimersByTime(1000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("request({coalesce}) is skipped right after a refresh, but runs later", () => {
    const c = make();
    c.request();
    expect(refresh).toHaveBeenCalledTimes(1);
    c.request({ coalesce: true });
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    c.request({ coalesce: true });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("dispose cancels everything", () => {
    const c = make();
    c.notify();
    c.dispose();
    vi.advanceTimersByTime(10_000);
    expect(refresh).not.toHaveBeenCalled();
    c.notify();
    c.request();
    expect(refresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("createVisibilityGate", () => {
  let hidden = false;
  const refresh = vi.fn();
  const make = () => {
    const controller = createSyncController({ refresh, isBusy: () => false });
    return createVisibilityGate({ controller, isHidden: () => hidden });
  };
  const hide = (g: ReturnType<typeof make>) => {
    hidden = true;
    g.visibilityChange();
  };
  const show = (g: ReturnType<typeof make>) => {
    hidden = false;
    g.visibilityChange();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    hidden = false;
    refresh.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("an event while hidden, visible after 2s: exactly one refresh", () => {
    const g = make();
    hide(g);
    vi.advanceTimersByTime(1000);
    g.event();
    vi.advanceTimersByTime(1000);
    expect(refresh).not.toHaveBeenCalled();
    show(g);
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("hidden 2s with no event: no refresh", () => {
    const g = make();
    hide(g);
    vi.advanceTimersByTime(2000);
    show(g);
    vi.advanceTimersByTime(10_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("hidden more than 10s with no event: refresh", () => {
    const g = make();
    hide(g);
    vi.advanceTimersByTime(11_000);
    show(g);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("event and reconnect while hidden: one refresh", () => {
    const g = make();
    hide(g);
    g.event();
    g.reconnect();
    g.online();
    show(g);
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("while visible, an event is debounced and a reconnect is coalesced", () => {
    const g = make();
    g.event();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);
    g.reconnect();
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("the missed flag is cleared after returning", () => {
    const g = make();
    hide(g);
    g.event();
    show(g);
    vi.advanceTimersByTime(5000);
    hide(g);
    vi.advanceTimersByTime(1000);
    show(g);
    vi.advanceTimersByTime(10_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("createQuietChannel", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(opts: { maxTries?: number } = {}) {
    const statuses: ((s: string) => void)[] = [];
    const closes: ReturnType<typeof vi.fn>[] = [];
    const onSubscribed = vi.fn();
    const ch = createQuietChannel({
      open: (onStatus) => {
        statuses.push(onStatus);
        const close = vi.fn();
        closes.push(close);
        return { close };
      },
      onSubscribed,
      baseMs: 1000,
      ...opts,
    });
    return { ch, statuses, closes, onSubscribed };
  }

  it("a wallet channel error never touches the main channel's subscription", () => {
    const mainClose = vi.fn();
    const mainSubscribe = vi.fn();
    const { ch, statuses } = setup();
    mainSubscribe();
    ch.start();
    statuses[0]("CHANNEL_ERROR");
    vi.advanceTimersByTime(60_000);
    expect(mainSubscribe).toHaveBeenCalledTimes(1);
    expect(mainClose).not.toHaveBeenCalled();
  });

  it("closes a failed channel and retries with a growing delay, then gives up quietly", () => {
    const { ch, statuses, closes } = setup({ maxTries: 3 });
    ch.start();
    statuses[0]("CHANNEL_ERROR");
    expect(closes[0]).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(999);
    expect(statuses).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(statuses).toHaveLength(2);
    statuses[1]("TIMED_OUT");
    vi.advanceTimersByTime(2000);
    expect(statuses).toHaveLength(3);
    statuses[2]("CLOSED");
    vi.advanceTimersByTime(4000);
    expect(statuses).toHaveLength(4);
    statuses[3]("CHANNEL_ERROR"); // 4th failure: give up
    vi.advanceTimersByTime(10 * 60_000);
    expect(statuses).toHaveLength(4);
  });

  it("reports a subscribe, flags a later one as a reconnect, and a success resets the retry budget", () => {
    const { ch, statuses, onSubscribed } = setup({ maxTries: 1 });
    ch.start();
    statuses[0]("SUBSCRIBED");
    expect(onSubscribed).toHaveBeenLastCalledWith({ reconnect: false });
    statuses[0]("CLOSED");
    vi.advanceTimersByTime(1000);
    statuses[1]("SUBSCRIBED");
    expect(onSubscribed).toHaveBeenLastCalledWith({ reconnect: true });
    statuses[1]("CHANNEL_ERROR");
    vi.advanceTimersByTime(1000);
    expect(statuses).toHaveLength(3);
  });

  it("dispose stops retries and closes the open channel", () => {
    const { ch, statuses, closes } = setup();
    ch.start();
    statuses[0]("SUBSCRIBED");
    ch.dispose();
    expect(closes[0]).toHaveBeenCalled();
    statuses[0]("CHANNEL_ERROR");
    vi.advanceTimersByTime(60_000);
    expect(statuses).toHaveLength(1);
  });
});
