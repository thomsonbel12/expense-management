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
});
