// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({ commitEntry: vi.fn() }));
vi.mock("@/app/(app)/entry-actions", () => actions);

import RecurringBanner from "./RecurringBanner";
import { SAVE_UNSURE } from "@/lib/network";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const item = { id: "11111111-1111-4111-8111-111111111111", kind: "expense" as const, categoryId: "c", amount: 3_000_000, note: "tiền nhà", dueDate: "2026-12-05" };

describe("RecurringBanner", () => {
  it("records a fixed item on its due date, not today", async () => {
    actions.commitEntry.mockResolvedValue({ ok: true, savedIds: ["x"] });
    render(<RecurringBanner items={[item]} today="2026-12-16" />);
    expect(screen.getByText(/Ngày 5 đóng tiền nhà/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ghi" }));
    await waitFor(() => expect(actions.commitEntry).toHaveBeenCalled());
    expect(actions.commitEntry.mock.calls[0][0]).toMatchObject({ date: "2026-12-05", recurringItemId: item.id });
  });

  it("shows a message instead of crashing when the network fails", async () => {
    actions.commitEntry.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<RecurringBanner items={[item]} today="2026-12-16" />);
    fireEvent.click(screen.getByRole("button", { name: "Ghi" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(SAVE_UNSURE));
    expect(await screen.findByRole("button", { name: "Ghi" })).toBeTruthy();
  });
});
