import { describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { createClaudeParser } from "./parse";
import type { ParsedEntry, ParseContext } from "./schema";

const ctx: ParseContext = {
  today: "2026-12-16",
  categories: [
    { name: "Ăn uống", kind: "expense" },
    { name: "Khác", kind: "expense" },
    { name: "Lương", kind: "income" },
  ],
  openDebtPeople: ["Tuấn"],
};

const entry = (over: Partial<ParsedEntry> = {}): ParsedEntry => ({
  type: "transaction", kind: "expense", categoryName: "Ăn uống", amount: 3500,
  date: "2026-12-16", note: null, merchant: null, direction: null, person: null,
  monthlyRatePercent: null, uncertainFields: [], question: null, ...over,
});

function stub(res: { parsed_output: ParsedEntry | null; stop_reason?: string }) {
  const parse = vi.fn().mockResolvedValue({ stop_reason: "end_turn", ...res });
  return { parse, parser: createClaudeParser({ messages: { parse } } as unknown as Anthropic, "m") };
}

describe("claude parser", () => {
  it("text amount overrides the model's amount", async () => {
    const { parser } = stub({ parsed_output: entry() });
    expect((await parser.parse({ text: "trà sữa 35k" }, ctx)).amount).toBe(35000);
  });

  it("unknown category falls back to Khác and is flagged", async () => {
    const { parser } = stub({ parsed_output: entry({ categoryName: "Bí ẩn" }) });
    const r = await parser.parse({ text: "abc" }, ctx);
    expect(r.categoryName).toBe("Khác");
    expect(r.uncertainFields).toContain("categoryName");
  });

  it("invalid date becomes today; unknown debt person is flagged", async () => {
    const { parser } = stub({
      parsed_output: entry({ type: "debt_payment", person: "Lan", date: "2026-02-30", kind: null, categoryName: null }),
    });
    const r = await parser.parse({ text: "Lan trả" }, ctx);
    expect(r.date).toBe("2026-12-16");
    expect(r.uncertainFields).toContain("person");
  });

  it("null parsed_output → unclear", async () => {
    const { parser } = stub({ parsed_output: null });
    expect((await parser.parse({ text: "x" }, ctx)).type).toBe("unclear");
  });

  it("refusal → unclear", async () => {
    const { parser } = stub({ parsed_output: entry(), stop_reason: "refusal" });
    const r = await parser.parse({ text: "x" }, ctx);
    expect(r.type).toBe("unclear");
    expect(r.question).toBe("Mình chưa hiểu, bạn nhập tay giúp nhé");
  });

  it("sends image block first and effort low", async () => {
    const { parser, parse } = stub({ parsed_output: entry() });
    await parser.parse({ image: { base64: "AAA", mediaType: "image/png" } }, ctx);
    const req = parse.mock.calls[0][0];
    expect(req.messages[0].content[0]).toEqual({
      type: "image", source: { type: "base64", media_type: "image/png", data: "AAA" },
    });
    expect(req.messages[0].content[1].type).toBe("text");
    expect(req.output_config.effort).toBe("low");
    expect(req.max_tokens).toBe(2000);
    expect(req.system).toContain("2026-12-16");
    expect(req).not.toHaveProperty("temperature");
  });
});

describe("dates across the new year", () => {
  const jan = { ...ctx, today: "2027-01-02" };
  it("a day/month the model put in the future means last year", async () => {
    const { parser } = stub({ parsed_output: entry({ date: "2027-12-28" }) });
    expect((await parser.parse({ text: "cà phê 28/12 35k" }, jan)).date).toBe("2026-12-28");
  });
  it("a date still ahead a year back becomes today", async () => {
    const { parser } = stub({ parsed_output: entry({ date: "2028-03-01" }) });
    expect((await parser.parse({ text: "abc" }, jan)).date).toBe("2027-01-02");
  });
  it("past dates are kept", async () => {
    const { parser } = stub({ parsed_output: entry({ date: "2026-12-31" }) });
    expect((await parser.parse({ text: "lương 31/12" }, jan)).date).toBe("2026-12-31");
  });
});
