import { describe, expect, it, vi } from "vitest";
import { PAGE, readAll } from "./read-all";

describe("readAll", () => {
  it("pages past the 1000-row PostgREST cap and returns every row", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => ({ id: i }));
    const query = vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));
    const out = await readAll(query);
    expect(out).toHaveLength(2500);
    expect(out[2499]).toEqual({ id: 2499 });
    expect(query.mock.calls).toEqual([
      [0, PAGE - 1],
      [PAGE, 2 * PAGE - 1],
      [2 * PAGE, 3 * PAGE - 1],
    ]);
  });

  it("asks once more when the last page is exactly full", async () => {
    const rows = Array.from({ length: PAGE }, (_, i) => ({ id: i }));
    const query = vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));
    expect(await readAll(query)).toHaveLength(PAGE);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("throws on an error", async () => {
    await expect(readAll(async () => ({ data: null, error: { message: "boom" } }), "thong-ke")).rejects.toThrow("thong-ke: boom");
  });
});
