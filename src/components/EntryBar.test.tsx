// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({ interpretText: vi.fn(), interpretReceipt: vi.fn(), commitEntry: vi.fn() }));
vi.mock("@/app/(app)/entry-actions", () => ({
  ...actions,
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  receiptUrl: vi.fn(),
}));

import EntryBar from "./EntryBar";
import { NETWORK_ERROR } from "@/lib/network";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("EntryBar", () => {
  it("keeps the typed text and shows a network message when the action never answers", async () => {
    actions.interpretText.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<EntryBar userId="u" categories={[]} today="2026-12-16" />);
    const input = screen.getByLabelText("Ghi một khoản") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "trà sữa 35k" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
    await waitFor(() => expect(screen.getByText(NETWORK_ERROR)).toBeTruthy());
    expect(input.value).toBe("trà sữa 35k");
    expect(input.disabled).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
