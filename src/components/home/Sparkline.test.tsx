// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Sparkline from "./Sparkline";

const base = { prev: null, daysInMonth: 30, delta: null, label: "chart" };

describe("Sparkline budget", () => {
  it("draws the rule when the budget is near the spend", () => {
    render(<Sparkline {...base} values={[100_000, 200_000]} budget={500_000} />);
    expect(screen.getByText("Ngân sách 500k")).toBeTruthy();
  });
  it("names a budget far above the spend, with an arrow, instead of hiding it", () => {
    render(<Sparkline {...base} values={[100_000, 200_000]} budget={15_500_000} />);
    expect(screen.getByText("Ngân sách 15,5tr ↑")).toBeTruthy();
  });
});
