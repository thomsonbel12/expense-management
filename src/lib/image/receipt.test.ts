import { describe, expect, it } from "vitest";
import { MAX_RECEIPT_BYTES, isAcceptableReceipt } from "./receipt";

const jpeg = (size: number) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};

describe("isAcceptableReceipt", () => {
  it("takes a JPEG within the limit", () => {
    expect(isAcceptableReceipt(jpeg(300_000))).toBe(true);
    expect(isAcceptableReceipt(jpeg(MAX_RECEIPT_BYTES))).toBe(true);
  });
  it("refuses anything over 2 MB", () => {
    expect(MAX_RECEIPT_BYTES).toBe(2 * 1024 * 1024);
    expect(isAcceptableReceipt(jpeg(MAX_RECEIPT_BYTES + 1))).toBe(false);
  });
  it("refuses bytes that are not a JPEG", () => {
    expect(isAcceptableReceipt(new TextEncoder().encode("%PDF-1.7 not a photo"))).toBe(false);
    expect(isAcceptableReceipt(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isAcceptableReceipt(new Uint8Array(0))).toBe(false);
  });
});
