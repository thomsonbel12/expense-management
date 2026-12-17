// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({
  commitEntry: vi.fn(),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  receiptUrl: vi.fn(),
  monthTotals: vi.fn(async () => ({ ok: false })),
}));
vi.mock("@/app/(app)/entry-actions", () => actions);

import ConfirmCard, { type CategoryOption } from "./ConfirmCard";
import { NETWORK_ERROR, SAVE_UNSURE } from "@/lib/network";

const CAT = "22222222-2222-4222-8222-222222222222";
const categories: CategoryOption[] = [{ id: CAT, name: "Ăn uống", kind: "expense", systemKey: "an_uong" }];
const entry = {
  type: "transaction" as const,
  kind: "expense" as const,
  amount: 35000,
  categoryName: "Ăn uống",
  person: null,
  direction: null,
  monthlyRatePercent: null,
  date: "2026-12-16",
  note: "Trà sữa",
  merchant: null,
  question: null,
  uncertainFields: [],
};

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

describe("ConfirmCard network failures", () => {
  it("keeps the card open and warns the save may have gone through", async () => {
    actions.commitEntry.mockRejectedValue(new TypeError("Failed to fetch"));
    const onClose = vi.fn();
    render(
      <ConfirmCard
        request={{ mode: "create", entry, source: "receipt", receiptPath: "u/p.jpg" }}
        categories={categories}
        today="2026-12-16"
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(SAVE_UNSURE));
    expect(onClose).not.toHaveBeenCalled();
    // after an unsure save, cancelling must not delete the photo the saved row may point at
    const cancel = screen.getByRole("button", { name: "Huỷ" }) as HTMLButtonElement;
    await waitFor(() => expect(cancel.disabled).toBe(false));
    fireEvent.click(cancel);
    expect(onClose).toHaveBeenCalledWith({ saved: false, unsure: true });
  });

  it("shows the network message when a delete never answers", async () => {
    actions.deleteTransaction.mockRejectedValue(new TypeError("Failed to fetch"));
    render(
      <ConfirmCard
        request={{ mode: "edit", txn: { id: "t1", kind: "expense", categoryId: CAT, amount: 35000, date: "2026-12-16", note: "" } }}
        categories={categories}
        today="2026-12-16"
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    fireEvent.click(screen.getByRole("button", { name: "Bấm lần nữa để xoá" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(NETWORK_ERROR));
  });
});

describe("ConfirmCard receipt", () => {
  const txn = { id: "33333333-3333-4333-8333-333333333333", kind: "expense" as const, categoryId: CAT, amount: 35000, date: "2026-12-16", note: "" };

  it("shows the receipt of a transaction through a short-lived link", async () => {
    actions.receiptUrl.mockResolvedValue({ ok: true, url: "https://example.test/signed?token=t" });
    render(
      <ConfirmCard request={{ mode: "edit", txn: { ...txn, hasReceipt: true } }} categories={categories} today="2026-12-16" onClose={vi.fn()} />,
    );
    const link = await screen.findByRole("link", { name: /Xem hoá đơn/ });
    expect(link.getAttribute("href")).toBe("https://example.test/signed?token=t");
    expect(actions.receiptUrl).toHaveBeenCalledWith(txn.id);
  });

  it("asks for nothing when the transaction has no receipt", () => {
    render(<ConfirmCard request={{ mode: "edit", txn }} categories={categories} today="2026-12-16" onClose={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /Xem hoá đơn/ })).toBeNull();
    expect(actions.receiptUrl).not.toHaveBeenCalled();
  });

  it("says so when the link cannot be made", async () => {
    actions.receiptUrl.mockRejectedValue(new TypeError("Failed to fetch"));
    render(
      <ConfirmCard request={{ mode: "edit", txn: { ...txn, hasReceipt: true } }} categories={categories} today="2026-12-16" onClose={vi.fn()} />,
    );
    expect(await screen.findByText("Chưa tải được ảnh hoá đơn")).toBeTruthy();
  });
});

describe("ConfirmCard receipt switched to a debt", () => {
  it("reports the photo as dropped when the entry is saved as a debt", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: [] });
    const onClose = vi.fn();
    render(
      <ConfirmCard
        request={{ mode: "create", entry, source: "receipt", receiptPath: "u/p.jpg" }}
        categories={categories}
        today="2026-12-16"
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Cho mượn" }));
    fireEvent.change(screen.getByLabelText("Người"), { target: { value: "Tuấn" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0].type).toBe("debt_open");
    expect(onClose.mock.calls[0][0]).toMatchObject({ saved: true, receiptDropped: true });
  });

  it("keeps the photo when it is saved as a transaction", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: ["t"] });
    const onClose = vi.fn();
    render(
      <ConfirmCard
        request={{ mode: "create", entry, source: "receipt", receiptPath: "u/p.jpg" }}
        categories={categories}
        today="2026-12-16"
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0].receiptPath).toBe("u/p.jpg");
    expect(onClose.mock.calls[0][0].receiptDropped).toBeFalsy();
  });
});
