// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Sheet from "./Sheet";

const proto = HTMLDialogElement.prototype;
const saved = { showModal: proto.showModal, close: proto.close };

describe("Sheet", () => {
  let connectedAtClose: boolean[];
  beforeEach(() => {
    connectedAtClose = [];
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    proto.close = function (this: HTMLDialogElement) {
      connectedAtClose.push(this.isConnected);
      this.removeAttribute("open");
    };
  });
  afterEach(() => {
    cleanup();
    Object.assign(proto, saved);
  });

  it("closes the dialog while it is still in the page when it unmounts, so focus returns to the trigger", () => {
    const { unmount } = render(
      <Sheet title="Tuấn trả" onClose={vi.fn()}>
        <p>nội dung</p>
      </Sheet>,
    );
    unmount();
    expect(connectedAtClose).toEqual([true]);
  });

  it("sits on top of the on-screen keyboard and drops back when it closes", () => {
    const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    const { getByRole } = render(
      <Sheet title="Sửa danh mục" onClose={vi.fn()}>
        <input aria-label="Tên" />
      </Sheet>,
    );
    const dialog = getByRole("dialog", { hidden: true });
    expect(dialog.style.bottom).toBe("");
    vv.height = 500;
    vv.dispatchEvent(new Event("resize"));
    expect(dialog.style.bottom).toBe("344px");
    expect(dialog.style.maxHeight).toBe("460px");
    vv.height = 844;
    vv.dispatchEvent(new Event("resize"));
    expect(dialog.style.bottom).toBe("");
    Reflect.deleteProperty(window, "visualViewport");
  });
});
