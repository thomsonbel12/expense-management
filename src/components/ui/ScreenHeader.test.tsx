// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import ScreenHeader from "./ScreenHeader";

afterEach(cleanup);

describe("ScreenHeader", () => {
  it("renders on the paper: no ô ly element", () => {
    const { container } = render(<ScreenHeader title="Tháng 12" amount={0} />);
    expect(container.querySelector(".oly")).toBeNull();
    expect(container.querySelector('[class*="oly"]')).toBeNull();
  });

  it("shows the expense hero amount with a true minus (U+2212)", () => {
    render(<ScreenHeader title="Tháng 12" amount={1250000} amountKind="expense" amountLabel="Đã chi trong tháng" />);
    const hero = screen.getByText(/1\.250\.000/);
    expect(hero.textContent?.startsWith("−")).toBe(true);
    expect(hero.textContent).not.toContain("-");
  });
});
