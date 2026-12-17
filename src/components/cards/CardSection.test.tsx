// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/app/(app)/so-no/the/actions", () => ({
  createCard: vi.fn(),
  attachDebts: vi.fn(),
  updateCard: vi.fn(),
  deleteCard: vi.fn(),
  payCard: vi.fn(),
}));

import CardSection from "./CardSection";
import type { CardSummary } from "@/lib/cards";

afterEach(cleanup);

const card = (over: Partial<CardSummary>): CardSummary => ({
  id: "c1",
  name: "HSBC",
  dueDay: null,
  lateRateBp: 0,
  createdAt: "2026-12-01T00:00:00Z",
  owed: 0,
  nextDue: null,
  openDebtIds: [],
  ...over,
});

describe("CardSection", () => {
  it("lists each card with what is owed, and the due date when it has one", () => {
    render(
      <CardSection
        cards={[
          card({ id: "c1", name: "HSBC", dueDay: 10, nextDue: "2027-01-10", owed: 1204384 }),
          card({ id: "c2", name: "SPaylater", owed: 1453965 }),
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Thẻ & trả sau" })).toBeTruthy();
    expect(screen.getByText("HSBC")).toBeTruthy();
    expect(screen.getByText("SPaylater")).toBeTruthy();
    expect(screen.getByText("hạn 10/01")).toBeTruthy();
    expect(screen.getAllByText("hạn", { exact: false })).toHaveLength(1);
    expect(screen.getByRole("link", { name: /HSBC/ }).getAttribute("href")).toBe("/so-no/the/c1");
    expect(screen.getByText(/1\.204\.384/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thêm thẻ" })).toBeTruthy();
  });

  it("invites adding a card when there is none", () => {
    render(<CardSection cards={[]} />);
    expect(screen.getByRole("button", { name: "Thêm thẻ tín dụng hoặc ví trả sau" })).toBeTruthy();
  });
});
