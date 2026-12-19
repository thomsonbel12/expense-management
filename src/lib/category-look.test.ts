import { describe, expect, it } from "vitest";
import { categoryLook, formatLook, isValidLook, parseLook, pigmentFromId, PIGMENTS } from "./category-look";

describe("category look", () => {
  it("round-trips a chosen glyph and pigment, and ignores the seeded emoji", () => {
    expect(parseLook(formatLook("Coffee", "teal"))).toEqual({ glyph: "Coffee", pigment: "teal" });
    expect(parseLook(":rose")).toEqual({ glyph: null, pigment: "rose" });
    expect(parseLook("🍜")).toEqual({ glyph: null, pigment: null });
  });

  it("accepts only values the picker makes", () => {
    expect(isValidLook("Coffee:teal")).toBe(true);
    expect(isValidLook(":")).toBe(true);
    expect(isValidLook("Nope:teal")).toBe(false);
    expect(isValidLook("Coffee:pink")).toBe(false);
    expect(isValidLook("Coffee")).toBe(false);
  });

  it("falls back to the system look, then a colour that stays the same for the id", () => {
    expect(categoryLook({ systemKey: "an_uong", icon: "🍜" })).toEqual({ glyph: "Utensils", pigment: "red" });
    expect(categoryLook({ systemKey: "an_uong", icon: ":green" })).toEqual({ glyph: "Utensils", pigment: "green" });
    const a = categoryLook({ id: "1b6f0c2e-aaaa", systemKey: null, icon: "" });
    expect(a.glyph).toBeNull();
    expect(a.pigment).toBe(pigmentFromId("1b6f0c2e-aaaa"));
    expect(PIGMENTS).toContain(a.pigment);
    // ids spread over more than one colour
    expect(new Set(["a", "b", "c", "d", "e", "f"].map(pigmentFromId)).size).toBeGreaterThan(1);
  });
});
