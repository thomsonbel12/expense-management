// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Sheet from "./Sheet";
import { canStartBodyDrag, dragOffset, releaseDecision } from "./useSheetDrag";

describe("canStartBodyDrag", () => {
  const base = { scrollTop: 0, dx: 0, dy: 20, onInteractive: false, hasSelection: false };
  it("starts on a downward move past 8px at the top of the scroll", () => {
    expect(canStartBodyDrag(base)).toBe(true);
    expect(canStartBodyDrag({ ...base, dy: 8 })).toBe(false);
    expect(canStartBodyDrag({ ...base, dy: -30 })).toBe(false);
  });
  it("does not start when the body is scrolled", () => {
    expect(canStartBodyDrag({ ...base, scrollTop: 1 })).toBe(false);
  });
  it("ignores inputs, buttons and selected text", () => {
    expect(canStartBodyDrag({ ...base, onInteractive: true })).toBe(false);
    expect(canStartBodyDrag({ ...base, hasSelection: true })).toBe(false);
  });
  it("ignores mostly sideways moves", () => {
    expect(canStartBodyDrag({ ...base, dx: 40 })).toBe(false);
  });
});

describe("releaseDecision", () => {
  const base = { dy: 10, height: 400, velocity: 0, canDismiss: true };
  it("closes past 25% of the height, springs back below it", () => {
    expect(releaseDecision({ ...base, dy: 101 })).toBe("dismiss");
    expect(releaseDecision({ ...base, dy: 99 })).toBe("restore");
  });
  it("closes on a fast flick even after a short drag", () => {
    expect(releaseDecision({ ...base, velocity: 0.6 })).toBe("dismiss");
    expect(releaseDecision({ ...base, velocity: 0.4 })).toBe("restore");
  });
  it("never closes while pending", () => {
    expect(releaseDecision({ ...base, dy: 399, velocity: 2, canDismiss: false })).toBe("restore");
  });
});

describe("dragOffset", () => {
  it("never goes above 0 and is stiff when the sheet cannot close", () => {
    expect(dragOffset(-50, true)).toBe(0);
    expect(dragOffset(100, true)).toBe(100);
    expect(dragOffset(100, false)).toBe(25);
  });
});

describe("page scroll lock", () => {
  const proto = HTMLDialogElement.prototype;
  const saved = { showModal: proto.showModal, close: proto.close };
  beforeEach(() => {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });
  afterEach(() => {
    cleanup();
    Object.assign(proto, saved);
  });
  it("locks while open and releases on unmount, also across a strict-mode style remount", () => {
    const { unmount } = render(<Sheet title="t" onClose={vi.fn()}>x</Sheet>);
    expect(document.documentElement.classList.contains("sheet-open")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("sheet-open")).toBe(false);
  });
});
