// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/so-no/the/actions", () => ({ payCard: vi.fn() }));

import CardDueBanner from "./CardDueBanner";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);

const item = { cardId: "c1", name: "HSBC", dueDate: "2027-01-10", owed: 1204384 };

describe("CardDueBanner", () => {
  it("says which card is due, when, and how much", () => {
    render(<CardDueBanner items={[item]} today="2027-01-08" />);
    expect(screen.getByText("HSBC đến hạn 10/01: 1.204.384đ")).toBeTruthy();
  });

  it("opens Trả thẻ from Trả", () => {
    render(<CardDueBanner items={[item]} today="2027-01-08" />);
    fireEvent.click(screen.getByRole("button", { name: "Trả" }));
    expect(screen.getByRole("heading", { name: "Trả thẻ HSBC" })).toBeTruthy();
  });

  it("renders nothing without items", () => {
    const { container } = render(<CardDueBanner items={[]} today="2027-01-08" />);
    expect(container.innerHTML).toBe("");
  });
});
