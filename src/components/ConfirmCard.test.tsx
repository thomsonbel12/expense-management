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

describe("ConfirmCard Trả bằng", () => {
  const CARD = "33333333-3333-4333-8333-333333333333";
  const cards = [{ id: CARD, name: "HSBC" }];
  const create = { mode: "create" as const, entry, source: "text" as const };

  it("has no Trả bằng without cards", () => {
    render(<ConfirmCard request={create} categories={categories} today="2026-12-16" onClose={() => {}} />);
    expect(screen.queryByLabelText("Trả bằng")).toBeNull();
  });

  it("offers Tài khoản and each card for an expense, and saves the chosen card", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: ["x"] });
    render(<ConfirmCard request={create} categories={categories} cards={cards} today="2026-12-16" onClose={() => {}} />);
    const select = screen.getByLabelText("Trả bằng") as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Tài khoản", "HSBC"]);
    expect(select.value).toBe("");
    fireEvent.change(select, { target: { value: CARD } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).toMatchObject({ type: "transaction", kind: "expense", cardId: CARD });
  });

  it("saves without cardId when Tài khoản stays chosen", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: ["x"] });
    render(<ConfirmCard request={create} categories={categories} cards={cards} today="2026-12-16" onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).not.toHaveProperty("cardId");
  });

  it("hides Trả bằng for income", () => {
    render(<ConfirmCard request={create} categories={categories} cards={cards} today="2026-12-16" onClose={() => {}} />);
    fireEvent.click(screen.getByLabelText("Thu"));
    expect(screen.queryByLabelText("Trả bằng")).toBeNull();
  });

  it("locks amount, date and card when editing a purchase the card has paid on", () => {
    render(
      <ConfirmCard
        request={{
          mode: "edit",
          txn: { id: "t1", kind: "expense", categoryId: CAT, amount: 35000, date: "2026-12-16", note: "", card: { id: CARD, name: "HSBC", paid: true } },
        }}
        categories={categories}
        cards={cards}
        today="2026-12-16"
        onClose={() => {}}
      />,
    );
    expect((screen.getByLabelText("Số tiền") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Ngày") as HTMLInputElement).disabled).toBe(true);
    const select = screen.getByLabelText("Trả bằng") as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe(CARD);
    expect(screen.getByText("Món này đã trả một phần qua thẻ HSBC. Xoá lần trả trong thẻ trước.")).toBeTruthy();
  });

  it("sends the card change on edit (null for Tài khoản)", async () => {
    actions.updateTransaction.mockResolvedValue({ ok: true });
    render(
      <ConfirmCard
        request={{
          mode: "edit",
          txn: { id: "t1", kind: "expense", categoryId: CAT, amount: 35000, date: "2026-12-16", note: "", card: { id: CARD, name: "HSBC", paid: false } },
        }}
        categories={categories}
        cards={cards}
        today="2026-12-16"
        onClose={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Trả bằng"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.updateTransaction).toHaveBeenCalled());
    expect(actions.updateTransaction.mock.calls[0][1]).toMatchObject({ cardId: null });
  });
});

describe("ConfirmCard repayment person", () => {
  const people = { lent: ["Tuấn", "Lan"], borrowed: ["Chị Hoa", "SPaylater"] };
  const repayEntry = { ...entry, type: "debt_payment" as const, kind: null, categoryName: null, person: "tuan", direction: "lent" as const, note: null };

  it("picks the person from a list of open debts, matching what was typed", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: [] });
    render(<ConfirmCard request={{ mode: "create", entry: repayEntry, source: "text" }} categories={categories} debtPeople={people} today="2026-12-16" onClose={() => {}} />);
    const select = screen.getByLabelText("Người") as HTMLSelectElement;
    expect(select.tagName).toBe("SELECT");
    expect([...select.options].map((o) => o.text)).toEqual(["Chọn người", "Tuấn", "Lan"]);
    expect(select.value).toBe("Tuấn");
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).toMatchObject({ type: "debt_payment", direction: "lent", person: "Tuấn" });
  });

  it("lists the borrowed side (cards included) for Trả nợ", () => {
    render(<ConfirmCard request={{ mode: "create", entry: repayEntry, source: "text" }} categories={categories} debtPeople={people} today="2026-12-16" onClose={() => {}} />);
    fireEvent.click(screen.getByLabelText("Trả nợ"));
    const select = screen.getByLabelText("Người") as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Chọn người", "Chị Hoa", "SPaylater"]);
    expect(select.value).toBe("");
  });

  it("keeps a text box for a new debt (Cho mượn)", () => {
    render(<ConfirmCard request={{ mode: "create", entry: repayEntry, source: "text" }} categories={categories} debtPeople={people} today="2026-12-16" onClose={() => {}} />);
    fireEvent.click(screen.getByLabelText("Cho mượn"));
    expect((screen.getByLabelText("Người") as HTMLElement).tagName).toBe("INPUT");
  });

  it("Tiền đi qua tài khoản is on by default and saved with the entry", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: [] });
    render(<ConfirmCard request={{ mode: "create", entry: repayEntry, source: "text" }} categories={categories} debtPeople={people} today="2026-12-16" onClose={() => {}} />);
    expect((screen.getByLabelText("Tiền đi qua tài khoản") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).toMatchObject({ type: "debt_payment", cash: true });
  });

  it("a repayment in kind (trả bằng đồ) starts with the box off", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: [] });
    render(
      <ConfirmCard
        request={{ mode: "create", entry: repayEntry, source: "text", typed: "tuan trả bằng đồ 50k" }}
        categories={categories}
        debtPeople={people}
        today="2026-12-16"
        onClose={() => {}}
      />,
    );
    expect((screen.getByLabelText("Tiền đi qua tài khoản") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).toMatchObject({ cash: false });
  });

  it("an expense has no such box", () => {
    render(<ConfirmCard request={{ mode: "create", entry, source: "text" }} categories={categories} today="2026-12-16" onClose={() => {}} />);
    expect(screen.queryByLabelText("Tiền đi qua tài khoản")).toBeNull();
  });
});
