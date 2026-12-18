import "server-only";
import Anthropic from "@anthropic-ai/sdk";

const SYSTEM = `Bạn là trợ lý tài chính cá nhân thân thiện. Từ số liệu một tháng chi tiêu bên dưới, viết 3-4 câu nhận xét bằng tiếng Việt: điều nổi bật, so với tháng trước nếu có, nhóm nào nên để ý, và một gợi ý cụ thể. Giọng nhẹ nhàng, không phán xét. Chỉ dùng số liệu được cho, không bịa thêm. Viết thành một đoạn văn, không gạch đầu dòng, không tiêu đề.`;

export const FAKE_NOTE = "Tháng này bạn chi tiêu khá đều. Ăn uống vẫn là nhóm lớn nhất. Thử đặt ngân sách cho nhóm này để dễ theo dõi hơn.";

/** Writes the month note from `monthFacts` text. Returns null when the model declines. */
export async function writeMonthNote(facts: string): Promise<string | null> {
  if (process.env.AI_FAKE === "1") return FAKE_NOTE;
  const response = await new Anthropic().messages.create({
    model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
    max_tokens: 1000,
    system: SYSTEM,
    messages: [{ role: "user", content: facts }],
    output_config: { effort: "low" },
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  return text ? text.slice(0, 4000) : null;
}
