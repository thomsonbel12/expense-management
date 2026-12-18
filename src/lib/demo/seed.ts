import { z } from "zod";
import { addDays, lastDayOfMonth, monthOf } from "@/lib/dates";
import { planCardPayment, planCommit, type OpenDebt } from "@/lib/entries/commit";

// ---------------------------------------------------------------- shape
//
// The seed is handed to the reset_demo_user Postgres function (0004_reset_demo.sql).
// Categories are named by their system key (the function maps keys to the demo user's ids);
// rows that point at each other use local `ref` strings (the function gives them new uuids).

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const kind = z.enum(["expense", "income"]);
const positiveDong = z.number().int().safe().positive();
const dong = z.number().int().safe();
const ref = z.string().min(1).max(40);
const categoryKey = z.string().min(1).max(40);

const SeedTransaction = z.object({
  kind,
  category_key: categoryKey,
  amount: positiveDong,
  occurred_on: isoDate,
  note: z.string(),
  source: z.enum(["text", "receipt", "manual", "recurring"]),
  recurring_item_ref: ref.nullable(),
  /** names a card purchase's expense, for debts[].purchase_txn_ref (0008) */
  ref: ref.optional(),
});

const SeedInterestTransaction = z.object({
  kind,
  category_key: categoryKey,
  amount: positiveDong,
  occurred_on: isoDate,
  note: z.string(),
});

export const DemoSeedSchema = z.object({
  profile: z.object({ monthly_budget: positiveDong }),
  transactions: z.array(SeedTransaction),
  debts: z.array(
    z.object({
      ref,
      direction: z.enum(["lent", "borrowed"]),
      person: z.string().trim().min(1),
      principal: positiveDong,
      rate_bp: z.number().int().min(0),
      start_date: isoDate,
      note: z.string(),
      card_ref: ref.optional(),
      purchase_txn_ref: ref.optional(),
    }),
  ),
  cards: z
    .array(z.object({ ref, name: z.string().trim().min(1).max(40), due_day: z.number().int().min(1).max(31).nullable(), late_rate_bp: z.number().int().min(0) }))
    .optional(),
  debtEvents: z.array(
    z.object({
      debt_ref: ref,
      kind: z.enum(["payment", "adjustment"]),
      on_date: isoDate,
      amount: dong,
      interest_part: dong,
      principal_part: dong,
      note: z.string(),
      interest_transaction: SeedInterestTransaction.nullable(),
    }),
  ),
  recurringItems: z.array(
    z.object({
      ref,
      kind,
      category_key: categoryKey,
      amount: positiveDong,
      day_of_month: z.number().int().min(1).max(31),
      note: z.string(),
      active: z.boolean(),
    }),
  ),
});

export type DemoSeed = z.infer<typeof DemoSeedSchema>;
type SeedTxn = DemoSeed["transactions"][number];

// ---------------------------------------------------------------- helpers

const BUDGET = 8_000_000;
/** Ăn uống / Đi lại / Mua sắm per month stop here, so a month stays under budget × 1.1. */
const DAILY_SPEND_CAP = BUDGET * 1.1 - 2_500_000 - 2_000_000;

/** `YYYY-MM` shifted by `n` months. */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

function dayOf(month: string, day: number): string {
  return `${month}-${String(Math.min(day, lastDayOfMonth(month))).padStart(2, "0")}`;
}

/** Small deterministic PRNG keyed by a string (FNV-1a hash → mulberry32). */
function rng(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, items: readonly T[]): T {
  return items[Math.floor(r() * items.length)];
}

/** A round amount in [min, max], step 5.000đ. */
function amountIn(r: () => number, min: number, max: number): number {
  const steps = (max - min) / 5000;
  return min + Math.floor(r() * (steps + 1)) * 5000;
}

const BREAKFAST = ["Bánh mì", "Phở bò", "Xôi gà", "Bún bò", "Hủ tiếu"] as const;
const LUNCH = ["Cơm trưa", "Cơm tấm", "Bún chả", "Mì Quảng", "Cơm văn phòng"] as const;
const DRINKS = ["Cà phê sữa đá", "Trà sữa", "Nước mía", "Cà phê muối"] as const;
const RIDES = [
  ["Đổ xăng", 60_000, 100_000],
  ["Grab đi làm", 35_000, 70_000],
  ["Gửi xe", 5_000, 10_000],
] as const;
const SHOPPING = ["Siêu thị", "Shopee", "Mua áo", "Đồ dùng nhà tắm", "Tạp hoá"] as const;

// ---------------------------------------------------------------- seed

/**
 * Demo data for the current and two previous months, ending on `today` (never after it).
 * Pure and deterministic: the same `today` gives the same seed. Debt events come from
 * planCommit (the same engine the app uses), so their interest/principal splits replay cleanly.
 */
export function buildDemoSeed(today: string): DemoSeed {
  const thisMonth = monthOf(today);
  const months = [shiftMonth(thisMonth, -2), shiftMonth(thisMonth, -1), thisMonth];
  const upToToday = <T extends { occurred_on: string }>(rows: T[]) => rows.filter((t) => t.occurred_on <= today);

  // ------------------------------------------------ recurring items and fixed monthly rows
  const recurringItems: DemoSeed["recurringItems"] = [
    { ref: "luong", kind: "income", category_key: "luong", amount: 12_000_000, day_of_month: 5, note: "Lương", active: true },
    { ref: "tien-nha", kind: "expense", category_key: "nha_o", amount: 2_500_000, day_of_month: 10, note: "Tiền nhà", active: true },
  ];

  const fixed: SeedTxn[] = months.flatMap((month): SeedTxn[] => [
    ...recurringItems.map((item) => ({
      kind: item.kind,
      category_key: item.category_key,
      amount: item.amount,
      occurred_on: dayOf(month, item.day_of_month),
      note: item.note,
      source: "recurring" as const,
      recurring_item_ref: item.ref,
    })),
    { kind: "expense", category_key: "gia_dinh", amount: 2_000_000, occurred_on: dayOf(month, 7), note: "Gửi về cho mẹ", source: "manual", recurring_item_ref: null },
    {
      kind: "income",
      category_key: "lai_tiet_kiem",
      amount: 180_000 + (Number(month.slice(5)) % 3) * 5_000,
      occurred_on: dayOf(month, 25),
      note: "Lãi sổ tiết kiệm",
      source: "manual",
      recurring_item_ref: null,
    },
  ]);

  // ------------------------------------------------ daily spending
  const daily: SeedTxn[] = [];
  const spentByMonth = new Map<string, number>();
  const spend = (occurred_on: string, category_key: string, amount: number, note: string) => {
    const month = monthOf(occurred_on);
    const spent = spentByMonth.get(month) ?? 0;
    if (spent + amount > DAILY_SPEND_CAP) return;
    spentByMonth.set(month, spent + amount);
    daily.push({ kind: "expense", category_key, amount, occurred_on, note, source: "text", recurring_item_ref: null });
  };
  for (let d = `${months[0]}-01`; d <= today; d = addDays(d, 1)) {
    const r = rng(d);
    spend(d, "an_uong", amountIn(r, 25_000, 40_000), pick(r, BREAKFAST));
    spend(d, "an_uong", amountIn(r, 35_000, 55_000), pick(r, LUNCH));
    if (r() < 0.35) spend(d, "an_uong", amountIn(r, 25_000, 45_000), pick(r, DRINKS));
    if (r() < 0.3) {
      const [note, min, max] = pick(r, RIDES);
      spend(d, "di_lai", amountIn(r, min, max), note);
    }
    if (r() < 0.08) spend(d, "mua_sam", amountIn(r, 120_000, 350_000), pick(r, SHOPPING));
  }

  // ------------------------------------------------ debts (events planned by the app's engine)
  const debts: DemoSeed["debts"] = [
    { ref: "tuan", direction: "lent", person: "Tuấn", principal: 5_000_000, rate_bp: 200, start_date: dayOf(months[0], 3), note: "Mượn sửa xe" },
    { ref: "lan", direction: "lent", person: "Lan", principal: 1_500_000, rate_bp: 0, start_date: dayOf(months[1], 15), note: "Mượn mua vé tàu" },
    { ref: "chi-hoa", direction: "borrowed", person: "Chị Hoa", principal: 3_000_000, rate_bp: 0, start_date: dayOf(months[0], 20), note: "Mượn đóng học phí" },
  ];
  // ------------------------------------------------ a card: two purchases (each an expense too), one payment
  const CARD = "Thẻ tín dụng";
  const cards: NonNullable<DemoSeed["cards"]> = [{ ref: "the", name: CARD, due_day: 10, late_rate_bp: 0 }];
  const cardPurchases = [
    { ref: "the-tai-nghe", date: dayOf(months[1], 12), amount: 890_000, note: "Tai nghe" },
    { ref: "the-ao-khoac", date: dayOf(months[2], 3), amount: 650_000, note: "Áo khoác" },
  ].filter((p) => p.date <= today);
  const purchaseTxns: SeedTxn[] = cardPurchases.map((p) => ({
    kind: "expense",
    category_key: "mua_sam",
    amount: p.amount,
    occurred_on: p.date,
    note: p.note,
    source: "manual",
    recurring_item_ref: null,
    ref: p.ref,
  }));
  for (const p of cardPurchases) {
    debts.push({ ref: p.ref, direction: "borrowed", person: CARD, principal: p.amount, rate_bp: 0, start_date: p.date, note: p.note, card_ref: "the", purchase_txn_ref: p.ref });
  }

  const payments = [
    { debt: "tuan", date: dayOf(months[1], 3), amount: 1_100_000, note: "Trả bớt" },
    { debt: "chi-hoa", date: dayOf(months[1], 25), amount: 1_000_000, note: "Trả đợt 1" },
  ];
  const interestCategory = { lai_cho_muon: "lai_cho_muon", lai_di_vay: "lai_di_vay" }; // keys, not ids
  const openDebts: OpenDebt[] = debts.map((d) => ({
    id: d.ref,
    person: d.person,
    direction: d.direction,
    terms: { principal: d.principal, rateBp: d.rate_bp, startDate: d.start_date },
    events: [],
  }));
  const debtEvents: DemoSeed["debtEvents"] = [];
  for (const p of payments.filter((x) => x.date <= today)) {
    const debt = openDebts.find((d) => d.id === p.debt)!;
    const planned = planCommit(
      { type: "debt_payment", direction: debt.direction, person: debt.person, amount: p.amount, date: p.date, note: p.note, cash: false },
      [debt],
      interestCategory,
    ).inserts.debtEvents!;
    for (const e of planned) {
      debt.events.push({ kind: e.kind, onDate: e.on_date, amount: e.amount, interestPart: e.interest_part, principalPart: e.principal_part });
      const t = e.interest_transaction;
      debtEvents.push({
        debt_ref: e.debt_id,
        kind: e.kind,
        on_date: e.on_date,
        amount: e.amount,
        interest_part: e.interest_part,
        principal_part: e.principal_part,
        note: e.note,
        interest_transaction: t ? { kind: t.kind, category_key: t.category_id, amount: t.amount, occurred_on: t.occurred_on, note: t.note } : null,
      });
    }
  }

  // Trả thẻ on the 1st of this month: last month's purchase, as the app would split it
  const cardPayDate = dayOf(months[2], 1);
  const cardDebts = openDebts.filter((d) => cardPurchases.some((p) => p.ref === d.id));
  if (cardDebts.length > 0 && cardPayDate <= today && cardDebts.some((d) => d.terms.startDate <= cardPayDate)) {
    const planned = planCardPayment({ name: CARD }, cardDebts.filter((d) => d.terms.startDate <= cardPayDate), 890_000, cardPayDate, "Trả thẻ", interestCategory).inserts.debtEvents!;
    for (const e of planned) {
      debtEvents.push({ debt_ref: e.debt_id, kind: e.kind, on_date: e.on_date, amount: e.amount, interest_part: e.interest_part, principal_part: e.principal_part, note: e.note, interest_transaction: null });
    }
  }

  const transactions = upToToday([...fixed, ...daily, ...purchaseTxns]).sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : 0));

  return { profile: { monthly_budget: BUDGET }, transactions, debts, cards, debtEvents, recurringItems };
}
