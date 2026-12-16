import { describe, it, expect } from "vitest";
import { parseVndAmount, extractAmount, formatVnd, formatVndShort } from "./money";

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
