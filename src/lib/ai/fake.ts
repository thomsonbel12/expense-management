import { extractAmount } from "@/lib/money";
import {
  unclearEntry,
  type ParseContext,
  type ParseInput,
  type ParsedEntry,
} from "./schema";
import type { EntryParser } from "./parse";

// Matches the amount phrase so it can be stripped from the note.
const AMOUNT_PHRASE =
  /\d[\d.,]*\s*(?:triệu|trieu|tr|nghìn|ngàn|ngan|k|đ|d|vnđ|vnd)?(?:\s*\d+)?(?:\s*rưỡi|\s*ruoi)?/giu;

function makeNote(text: string): string {
  const cleaned = text.replace(AMOUNT_PHRASE, " ").replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "";
}

function base(ctx: ParseContext): ParsedEntry {
  return { ...unclearEntry(), type: "transaction", question: null, date: ctx.today };
}

export function fakeParse(input: ParseInput, ctx: ParseContext): ParsedEntry {
  if (!("text" in input)) return unclearEntry();
  const text = input.text.trim();
  const lower = text.toLowerCase();
  const amount = extractAmount(text);
  if (amount === null) return unclearEntry();

  const debtPerson = (re: RegExp) => text.match(re)?.[1]?.trim() ?? null;

  const lent = debtPerson(/cho\s+(\S+)\s+(?:mượn|vay)/iu);
  if (lent) {
    const rate = lower.match(/lãi\s*(\d+(?:[.,]\d+)?)\s*%/u);
    return {
      ...base(ctx),
      type: "debt_open",
      direction: "lent",
      person: lent,
      amount,
      monthlyRatePercent: rate ? Number(rate[1].replace(",", ".")) : null,
    };
  }
  const borrowed = debtPerson(/mượn\s+(\S+)/iu);
  if (borrowed) {
    return { ...base(ctx), type: "debt_open", direction: "borrowed", person: borrowed, amount };
  }
  const repaid = debtPerson(/^(\S+)\s+trả/iu);
  if (repaid) {
    return { ...base(ctx), type: "debt_payment", person: repaid, amount };
  }

  const income = /lương|thưởng|luong|thuong/iu.test(lower);
  const housing = /tiền\s+trọ|tiền\s+nhà|thuê\s+nhà|tien\s+tro|tien\s+nha|thue\s+nha/iu.test(lower);
  const kind = income ? "income" : "expense";
  const wanted = income ? "Lương" : housing ? "Nhà ở" : "Ăn uống";
  const category =
    ctx.categories.find((c) => c.kind === kind && c.name === wanted)?.name ?? wanted;
  return {
    ...base(ctx),
    kind,
    categoryName: category,
    amount,
    note: makeNote(text),
  };
}

export function createFakeParser(): EntryParser {
  return { parse: async (input, ctx) => fakeParse(input, ctx) };
}
