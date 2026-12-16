import { z } from "zod";

export const ParsedEntrySchema = z.object({
  type: z.enum(["transaction", "debt_open", "debt_payment", "unclear"]),
  kind: z.enum(["expense", "income"]).nullable(),
  categoryName: z.string().nullable(),
  amount: z.number().int().nullable(),
  date: z.string().nullable(), // YYYY-MM-DD
  note: z.string().nullable(),
  merchant: z.string().nullable(),
  direction: z.enum(["lent", "borrowed"]).nullable(),
  person: z.string().nullable(),
  monthlyRatePercent: z.number().nullable(),
  uncertainFields: z.array(z.string()),
  question: z.string().nullable(),
});

export type ParsedEntry = z.infer<typeof ParsedEntrySchema>;

export type ParseContext = {
  today: string;
  categories: { name: string; kind: "expense" | "income" }[];
  openDebtPeople: string[];
};

export type ParseInput =
  | { text: string }
  | {
      image: {
        base64: string;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
      };
    };

export const UNCLEAR_QUESTION = "Mình chưa hiểu, bạn nhập tay giúp nhé";

export function unclearEntry(question: string = UNCLEAR_QUESTION): ParsedEntry {
  return {
    type: "unclear",
    kind: null,
    categoryName: null,
    amount: null,
    date: null,
    note: null,
    merchant: null,
    direction: null,
    person: null,
    monthlyRatePercent: null,
    uncertainFields: [],
    question,
  };
}
