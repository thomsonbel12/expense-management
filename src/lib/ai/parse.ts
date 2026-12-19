import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { extractAmount } from "@/lib/money";
import { createFakeParser } from "./fake";
import {
  ParsedEntrySchema,
  unclearEntry,
  type ParseContext,
  type ParseInput,
  type ParsedEntry,
} from "./schema";

export type { ParsedEntry, ParseContext, ParseInput } from "./schema";

export interface EntryParser {
  parse(input: ParseInput, ctx: ParseContext): Promise<ParsedEntry>;
}

const SYSTEM_STATIC = `Bạn là trợ lý nhập liệu cho ứng dụng sổ chi tiêu cá nhân của người Việt. Nhiệm vụ: đọc một câu tiếng Việt hoặc ảnh hóa đơn và trả về đúng một bản ghi có cấu trúc.

Quy tắc:
- Số tiền là số nguyên đồng VND (35k = 35000, 1tr2 = 1200000, 2 triệu rưỡi = 2500000).
- type "transaction": chi tiêu (kind "expense") hoặc thu nhập (kind "income"). categoryName phải chọn đúng một tên trong danh sách danh mục bên dưới, khớp với kind.
- Ảnh hóa đơn: trả "transaction" kind "expense", amount là tổng tiền của hóa đơn, merchant là tên cửa hàng.
- Cho vay / đi vay: "cho X mượn", "X vay" → type "debt_open", direction "lent", person X. "mượn X", "vay X" → type "debt_open", direction "borrowed". "X trả", "trả X" → type "debt_payment" với person tương ứng. monthlyRatePercent là lãi %/tháng nếu có nói, ngược lại null.
- Ngày: "hôm nay", "hôm qua", "hôm kia", "thứ 2 tuần trước"... tính từ ngày hôm nay bên dưới; trả về dạng YYYY-MM-DD. Không nói ngày thì dùng hôm nay. Ngày ghi không kèm năm (như "28/12") là ngày gần nhất không ở tương lai, nên đầu tháng 1 thì "28/12" là tháng 12 năm trước.
- Trường nào không chắc chắn thì liệt kê tên trường đó trong uncertainFields (ví dụ "amount", "categoryName", "person").
- Nếu không hiểu hoặc không phải ghi chép tiền bạc: type "unclear" và đặt một câu hỏi ngắn trong question.
- note là mô tả ngắn gọn; các trường không áp dụng để null.`;

function buildSystem(ctx: ParseContext): string {
  const cats = ctx.categories.map((c) => `- ${c.name} (${c.kind === "expense" ? "chi" : "thu"})`).join("\n");
  const people = ctx.openDebtPeople.length ? ctx.openDebtPeople.join(", ") : "(chưa có)";
  return `${SYSTEM_STATIC}

# Bối cảnh
Hôm nay: ${ctx.today}
Danh mục:
${cats}
Người đang có khoản vay/nợ chưa tất toán: ${people}`;
}

export function postProcess(
  input: ParseInput,
  raw: ParsedEntry,
  ctx: ParseContext,
): ParsedEntry {
  const out: ParsedEntry = { ...raw, uncertainFields: [...raw.uncertainFields] };

  if ("text" in input) {
    const amount = extractAmount(input.text);
    if (amount !== null) out.amount = amount;
  }

  if (out.type === "transaction") {
    const kind = out.kind ?? "expense";
    out.kind = kind;
    const known = ctx.categories.some(
      (c) => c.kind === kind && c.name === out.categoryName,
    );
    if (!known) {
      out.categoryName = "Khác";
      if (!out.uncertainFields.includes("categoryName")) {
        out.uncertainFields.push("categoryName");
      }
    }
  }

  const validDate =
    out.date !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(out.date) &&
    !Number.isNaN(Date.parse(`${out.date}T00:00:00Z`)) &&
    new Date(`${out.date}T00:00:00Z`).toISOString().slice(0, 10) === out.date;
  if (!validDate) out.date = ctx.today;
  // "28/12" typed on 2/1 comes back with this year: nothing is logged ahead, so it means last year
  if (out.date! > ctx.today) {
    const lastYear = `${Number(out.date!.slice(0, 4)) - 1}${out.date!.slice(4)}`;
    out.date = lastYear <= ctx.today && !lastYear.endsWith("-02-29") ? lastYear : ctx.today;
  }

  if (out.type === "debt_payment") {
    const person = out.person?.trim().toLowerCase();
    const found = person
      ? ctx.openDebtPeople.some((p) => p.trim().toLowerCase() === person)
      : false;
    if (!found && !out.uncertainFields.includes("person")) {
      out.uncertainFields.push("person");
    }
  }

  return out;
}

export function createClaudeParser(client: Anthropic, model: string): EntryParser {
  return {
    async parse(input, ctx) {
      const content: Anthropic.ContentBlockParam[] =
        "image" in input
          ? [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: input.image.mediaType,
                  data: input.image.base64,
                },
              },
              { type: "text", text: "Đọc hóa đơn này." },
            ]
          : [{ type: "text", text: input.text }];

      const response = await client.messages.parse({
        model,
        max_tokens: 2000,
        system: buildSystem(ctx),
        messages: [{ role: "user", content }],
        output_config: { effort: "low", format: zodOutputFormat(ParsedEntrySchema) },
      });

      if (response.stop_reason === "refusal" || !response.parsed_output) {
        return unclearEntry();
      }
      return postProcess(input, response.parsed_output, ctx);
    },
  };
}

export function getEntryParser(): EntryParser {
  if (process.env.AI_FAKE === "1") return createFakeParser();
  return createClaudeParser(
    new Anthropic(),
    process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
  );
}
