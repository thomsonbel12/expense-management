// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Money from "./Money";

afterEach(cleanup);

describe("Money", () => {
  it("shows an expense with a true minus sign in the accent", () => {
    const { container } = render(<Money amount={35000} kind="expense" />);
    const el = container.firstElementChild!;
    expect(el.textContent).toBe("−35.000đ");
    expect(el.className).toContain("text-accent-text");
  });

  it("shows income with a plus sign, in the gain ink", () => {
    const { container } = render(<Money amount={12000000} kind="income" />);
    const el = container.firstElementChild!;
    expect(el.textContent).toBe("+12.000.000đ");
    expect(el.className).toContain("text-gain");
  });

  it("shows neutral zero without a sign", () => {
    const { container } = render(<Money amount={0} kind="neutral" />);
    expect(container.firstElementChild!.textContent).toBe("0đ");
  });

  it("shows debt in ink without a sign", () => {
    const { container } = render(<Money amount={1540000} kind="debt" />);
    const el = container.firstElementChild!;
    expect(el.textContent).toBe("1.540.000đ");
    expect(el.className).toContain("text-ink");
  });

  it("uses tabular numerals at every size", () => {
    for (const size of ["hero", "row", "caption"] as const) {
      const { container } = render(<Money amount={50000} kind="expense" size={size} />);
      expect(container.firstElementChild!.className).toContain("tabular-nums");
      cleanup();
    }
  });

  it("treats a negative amount by its absolute value; the kind decides the sign", () => {
    const { container } = render(<Money amount={-35000} kind="expense" />);
    expect(container.firstElementChild!.textContent).toBe("−35.000đ");
  });
});
