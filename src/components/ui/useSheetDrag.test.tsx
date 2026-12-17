// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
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

const proto = HTMLDialogElement.prototype;
const saved = { showModal: proto.showModal, close: proto.close };

function stubDialog() {
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}

describe("page scroll lock", () => {
  const html = document.documentElement;
  beforeEach(() => {
    stubDialog();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(window, "scrollY", { value: 120, configurable: true });
  });
  afterEach(() => {
    cleanup();
    Object.assign(proto, saved);
  });

  it("pins the body at the scroll offset under StrictMode and restores it on unmount", () => {
    const { unmount } = render(
      <StrictMode>
        <Sheet title="t" onClose={vi.fn()}>
          x
        </Sheet>
      </StrictMode>,
    );
    expect(html.classList.contains("sheet-open")).toBe(true);
    expect(document.body.style.top).toBe("-120px");
    unmount();
    expect(html.classList.contains("sheet-open")).toBe(false);
    expect(document.body.style.top).toBe("");
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 120);
  });

  it("stays locked until the last of two nested sheets closes", () => {
    const a = render(<Sheet title="a" onClose={vi.fn()}>x</Sheet>);
    const b = render(<Sheet title="b" onClose={vi.fn()}>x</Sheet>);
    expect(document.body.style.top).toBe("-120px");
    b.unmount();
    expect(html.classList.contains("sheet-open")).toBe(true);
    expect(document.body.style.top).toBe("-120px");
    a.unmount();
    expect(html.classList.contains("sheet-open")).toBe(false);
    expect(document.body.style.top).toBe("");
  });
});

describe("swipe on a sheet whose parent refuses to close", () => {
  beforeEach(() => {
    stubDialog();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { value: 400, configurable: true });
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    Object.assign(proto, saved);
    // @ts-expect-error remove the stub
    delete HTMLElement.prototype.offsetHeight;
  });

  const fire = (el: Element, type: string, y: number, t: number) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: y });
    Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: "touch" }, timeStamp: { value: t } });
    act(() => {
      el.dispatchEvent(e);
    });
  };
  const swipe = (grip: Element, dy: number) => {
    fire(grip, "pointerdown", 0, 0);
    fire(grip, "pointermove", dy / 2, 20);
    fire(grip, "pointermove", dy, 40);
    fire(grip, "pointerup", dy, 40);
  };

  it("slides back to 0 when onClose does nothing, and can be dragged again", async () => {
    const onClose = vi.fn();
    const { container } = render(<Sheet title="t" onClose={onClose}>x</Sheet>);
    const dialog = container.querySelector("dialog")!;
    const grip = container.querySelector("[data-sheet-grip]")!;
    swipe(grip, 300);
    expect(dialog.style.transform).toBe("translateY(400px)");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(260); // exit transition fallback, then the dismiss call
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100); // two frames, then the spring back
    });
    expect(dialog.style.transform).toBe("");
    expect(dialog.style.pointerEvents).toBe("");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    swipe(grip, 300);
    expect(dialog.style.transform).toBe("translateY(400px)");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("springs back without calling onClose when canDismiss is false", async () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="t" onClose={onClose} canDismiss={() => false}>
        x
      </Sheet>,
    );
    swipe(container.querySelector("[data-sheet-grip]")!, 380);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector("dialog")!.style.transform).toBe("");
  });

  it("ignores a bubbled child transition but ends on its own transform transition", async () => {
    const onClose = vi.fn();
    const { container } = render(<Sheet title="t" onClose={onClose}>x</Sheet>);
    const dialog = container.querySelector("dialog")!;
    swipe(container.querySelector("[data-sheet-grip]")!, 300);
    const ev = (target: Element, prop: string) => {
      const e = new Event("transitionend", { bubbles: true });
      Object.defineProperty(e, "propertyName", { value: prop });
      act(() => {
        target.dispatchEvent(e);
      });
    };
    ev(container.querySelector("h2")!, "transform");
    ev(dialog, "opacity");
    expect(onClose).not.toHaveBeenCalled();
    ev(dialog, "transform");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
