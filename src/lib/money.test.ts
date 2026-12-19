import { describe, it, expect } from "vitest";
import { amountSuggestions, parseVndAmount, extractAmount, formatVnd, formatVndShort, formatSignedVnd, formatAmountInput, caretAfterDigits } from "./money";

describe("parseVndAmount", () => {
  it.each([
    ["35k", 35_000], ["35K", 35_000], ["35.000", 35_000], ["35000", 35_000],
    ["2tr", 2_000_000], ["2 triệu", 2_000_000], ["1tr2", 1_200_000], ["1tr25", 1_250_000],
    ["1,5tr", 1_500_000], ["1.5tr", 1_500_000], ["2 triệu rưỡi", 2_500_000],
    ["500 nghìn", 500_000], ["500 ngàn", 500_000], ["12tr", 12_000_000],
    ["1.200.000", 1_200_000],
  ])("parseVndAmount(%s) = %i", (s, v) => expect(parseVndAmount(s)).toBe(v));
  it("rejects non-amounts", () => {
    expect(parseVndAmount("abc")).toBeNull();
    expect(parseVndAmount("0k")).toBeNull();
    expect(parseVndAmount("2%")).toBeNull();
  });
});
describe("extractAmount", () => {
  it("extracts from text", () => {
    expect(extractAmount("trà sữa 35k")).toBe(35_000);
    expect(extractAmount("đổ xăng 50k hôm qua")).toBe(50_000);
    expect(extractAmount("cho Tuấn mượn 2tr lãi 2%")).toBe(2_000_000);
    expect(extractAmount("ăn sáng")).toBeNull();
  });
});
describe("format", () => {
  it("formats", () => {
    expect(formatVnd(35000)).toBe("35.000đ");
    expect(formatVnd(1200000)).toBe("1.200.000đ");
    expect(formatVnd(-35000)).toBe("-35.000đ");
    expect(formatVndShort(85_000)).toBe("85k");
  });
  it.each([
    [1_540_000, "1,54tr"], [3_200_000, "3,2tr"], [2_000_000, "2tr"], [78_667, "78,7k"],
    [85_000, "85k"], [999_950, "1tr"], [1_995_000, "2tr"], [99_950, "100k"], [999_400, "999,4k"], [500, "500đ"], [0, "0đ"], [-85_000, "-85k"],
  ])("formatVndShort(%i) = %s", (n, s) => expect(formatVndShort(n)).toBe(s));
});
describe("formatAmountInput", () => {
  it.each([
    ["1000000", "", "1.000.000"],
    ["1.0000", "1.000", "10.000"],
    ["10.00", "10.000", "1.000"],
    ["1.000.0000", "1.000.000", "10.000.000"],
    ["05", "0", "5"],
    ["", "5", ""],
  ])("groups plain digits: %s (was %s) -> %s", (next, prev, out) => expect(formatAmountInput(next, prev)).toBe(out));
  it.each([
    ["35k", "35"],
    ["1tr", "1t"],
    ["1.", "1"],
    ["1.5", "1."],
    ["1,5tr", "1,5t"],
  ])("leaves shorthand alone: %s (was %s)", (next, prev) => expect(formatAmountInput(next, prev)).toBe(next));
  it("puts the caret after the same number of digits", () => {
    expect(caretAfterDigits("1.000.000", 4)).toBe(5);
    expect(caretAfterDigits("1.000", 0)).toBe(0);
    expect(caretAfterDigits("10.000", 5)).toBe(6);
  });
});

describe("formatSignedVnd", () => {
  it("uses a true minus for a negative balance and no sign otherwise", () => {
    expect(formatSignedVnd(-6525000)).toBe("−6.525.000đ");
    expect(formatSignedVnd(5475000)).toBe("5.475.000đ");
    expect(formatSignedVnd(0)).toBe("0đ");
  });
});

describe("amountSuggestions", () => {
  it("reads a short figure as thousands", () => {
    expect(amountSuggestions("45")).toEqual([45_000, 450_000, 4_500_000]);
    expect(amountSuggestions("5")).toEqual([5_000, 50_000, 500_000]);
  });
  it("leaves full amounts and zero alone", () => {
    expect(amountSuggestions("4.500")).toEqual([]);
    expect(amountSuggestions("4500")).toEqual([]);
    expect(amountSuggestions("0")).toEqual([]);
    expect(amountSuggestions("")).toEqual([]);
  });
});
