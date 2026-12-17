// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({ interpretText: vi.fn(), interpretReceipt: vi.fn(), commitEntry: vi.fn() }));
vi.mock("@/app/(app)/entry-actions", () => ({
  ...actions,
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  receiptUrl: vi.fn(),
  monthTotals: vi.fn(async () => ({ ok: false })),
}));

const storage = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabase: () => ({ storage: { from: () => storage } }),
}));
vi.mock("@/lib/image/compress", () => ({ compressImage: async () => new Blob(["x"], { type: "image/jpeg" }) }));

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
    await waitFor(() => expect(input.disabled).toBe(false));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("EntryBar receipt", () => {
  const CAT = "22222222-2222-4222-8222-222222222222";
  const categories = [{ id: CAT, name: "Ăn uống", kind: "expense" as const, systemKey: "an_uong" }];
  const entry = {
    type: "transaction" as const, kind: "expense" as const, amount: 35000, categoryName: "Ăn uống", person: null,
    direction: null, monthlyRatePercent: null, date: "2026-12-16", note: "Trà sữa", merchant: null, question: null,
    uncertainFields: [],
  };

  it("deletes the uploaded photo when the reading is saved as a debt", async () => {
    storage.upload.mockResolvedValue({ error: null });
    storage.remove.mockResolvedValue({ error: null });
    actions.interpretReceipt.mockResolvedValue({ ok: true, entry });
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: [] });
    const { container } = render(<EntryBar userId="u" categories={categories} today="2026-12-16" />);
    const file = new File(["x"], "r.jpg", { type: "image/jpeg" });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    await screen.findByRole("radio", { name: "Cho mượn" });
    fireEvent.click(screen.getByRole("radio", { name: "Cho mượn" }));
    fireEvent.change(screen.getByLabelText("Người"), { target: { value: "Tuấn" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(storage.remove).toHaveBeenCalled());
    const uploaded = storage.upload.mock.calls[0][0];
    expect(storage.remove).toHaveBeenCalledWith([uploaded]);
  });
});
