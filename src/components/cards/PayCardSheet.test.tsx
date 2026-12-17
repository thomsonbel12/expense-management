// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({ payCard: vi.fn() }));
vi.mock("@/app/(app)/so-no/the/actions", () => actions);

import PayCardSheet from "./PayCardSheet";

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

const card = { id: "11111111-1111-4111-8111-111111111111", name: "HSBC", owed: 1204384 };

describe("PayCardSheet", () => {
  it("prefills what is owed and pays the card", async () => {
    actions.payCard.mockResolvedValue({ ok: true });
    const onDone = vi.fn();
    render(<PayCardSheet card={card} today="2026-12-17" onClose={() => {}} onDone={onDone} />);
    expect(screen.getByRole("heading", { name: "Trả thẻ HSBC" })).toBeTruthy();
    const amount = screen.getByLabelText("Số tiền") as HTMLInputElement;
    expect(amount.value).toBe("1.204.384");
    fireEvent.change(screen.getByLabelText("Ghi chú"), { target: { value: "kỳ 12" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(actions.payCard).toHaveBeenCalledWith(card.id, 1204384, "2026-12-17", "kỳ 12");
  });

  it("shows the server's error and stays open", async () => {
    actions.payCard.mockResolvedValue({ ok: false, error: "HSBC chỉ còn nợ 1.204.384đ", owed: 1204384 });
    const onDone = vi.fn();
    render(<PayCardSheet card={card} today="2026-12-17" onClose={() => {}} onDone={onDone} />);
    fireEvent.change(screen.getByLabelText("Số tiền"), { target: { value: "2tr" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("HSBC chỉ còn nợ 1.204.384đ"));
    expect(onDone).not.toHaveBeenCalled();
  });
});
