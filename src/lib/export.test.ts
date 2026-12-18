import { describe, expect, it, vi } from "vitest";
import { buildExport, restoreBundle, toCsv, validateBundle, type ExportBundle } from "./export";

const CAT_FOOD = "0b6f1c1e-1111-4111-8111-111111111111";
const CAT_SALARY = "0b6f1c1e-2222-4222-8222-222222222222";
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const sample: ExportBundle = {
  version: 1,
  exportedAt: "2026-12-16T03:00:00.000Z",
  profile: { monthly_budget: 8000000 },
  categories: [
    { id: CAT_FOOD, user_id: USER, name: "Ăn uống", kind: "expense", icon: "🍜", system_key: "an_uong", created_at: "2026-01-01T00:00:00Z" },
    { id: CAT_SALARY, user_id: USER, name: "Lương", kind: "income", icon: "💰", system_key: "luong", created_at: "2026-01-01T00:00:00Z" },
  ],
  transactions: [
    {
      id: "0b6f1c1e-3333-4333-8333-333333333333",
      user_id: USER,
      kind: "expense",
      category_id: CAT_FOOD,
      amount: 35000,
      occurred_on: "2026-12-16",
      note: "Trà sữa",
      receipt_path: null,
      source: "text",
      recurring_item_id: null,
      debt_event_id: null,
      created_at: "2026-12-16T02:00:00Z",
    },
  ],
  debts: [
    {
      id: "0b6f1c1e-4444-4444-8444-444444444444",
      user_id: USER,
      direction: "lent",
      person: "Tuấn",
      principal: 2000000,
      rate_bp: 200,
      start_date: "2026-01-01",
      note: "",
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
  debtEvents: [],
  recurringItems: [
    {
      id: "0b6f1c1e-5555-4555-8555-555555555555",
      user_id: USER,
      kind: "expense",
      category_id: CAT_FOOD,
      amount: 3500000,
      day_of_month: 5,
      note: "Tiền nhà",
      active: true,
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
};

describe("toCsv", () => {
  const cats = { [CAT_FOOD]: { name: "Ăn uống" }, [CAT_SALARY]: { name: "Lương" } };
  const rows = [
    { id: "t1", kind: "expense" as const, categoryId: CAT_FOOD, amount: 35000, occurredOn: "2026-12-16", note: 'Trà "sữa", size L', source: "text" },
    { id: "t2", kind: "income" as const, categoryId: CAT_SALARY, amount: 12000000, occurredOn: "2026-12-05", note: "", source: "manual" },
  ];

  it("starts with a UTF-8 BOM and the Vietnamese header", () => {
    const csv = toCsv(rows, cats);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split("\r\n")[0]).toBe("Ngày,Loại,Danh mục,Số tiền,Ghi chú,Nguồn");
  });

  it("writes one CRLF line per row, quoting a note with quotes and commas", () => {
    const lines = toCsv(rows, cats).slice(1).split("\r\n");
    expect(lines).toHaveLength(4); // header, two rows, trailing empty after the last CRLF
    expect(lines[1]).toBe('2026-12-16,Chi,Ăn uống,35000,"Trà ""sữa"", size L",Gõ chữ');
    expect(lines[2]).toBe("2026-12-05,Thu,Lương,12000000,,Nhập tay");
    expect(lines[3]).toBe("");
  });

  it("quotes cells with line breaks", () => {
    const csv = toCsv([{ ...rows[0], note: "dòng 1\ndòng 2" }], cats);
    expect(csv).toContain('"dòng 1\ndòng 2"');
  });

  it("neutralises spreadsheet formulas in text cells", () => {
    const csv = toCsv(
      [
        { ...rows[0], note: "=HYPERLINK(\"x\")" },
        { ...rows[0], note: "+1" },
        { ...rows[0], note: "-2" },
        { ...rows[0], note: "@SUM(A1)" },
      ],
      { [CAT_FOOD]: { name: "=cmd" } },
    );
    const lines = csv.slice(1).split("\r\n");
    expect(lines[1]).toBe(`2026-12-16,Chi,'=cmd,35000,"'=HYPERLINK(""x"")",Gõ chữ`);
    expect(lines[2]).toContain(",'+1,");
    expect(lines[3]).toContain(",'-2,");
    expect(lines[4]).toContain(",'@SUM(A1),");
  });

  it("falls back when the category is unknown", () => {
    const lines = toCsv([{ ...rows[0], categoryId: "missing" }], cats).slice(1).split("\r\n");
    expect(lines[1].split(",")[2]).toBe("Khác");
  });
});

describe("validateBundle", () => {
  it("round-trips a sample bundle through JSON", () => {
    expect(validateBundle(JSON.parse(JSON.stringify(sample)))).toEqual(sample);
  });

  it("rejects version 2", () => {
    expect(() => validateBundle({ ...sample, version: 2 })).toThrow();
  });

  it("rejects wrong shapes", () => {
    expect(() => validateBundle(null)).toThrow();
    expect(() => validateBundle("hello")).toThrow();
    expect(() => validateBundle({ ...sample, transactions: "nope" })).toThrow();
    expect(() => validateBundle({ ...sample, transactions: [{ ...sample.transactions[0], amount: 1.5 }] })).toThrow();
    expect(() => validateBundle({ ...sample, transactions: [{ ...sample.transactions[0], amount: -1 }] })).toThrow();
    expect(() => validateBundle({ ...sample, categories: [{ ...sample.categories[0], kind: "other" }] })).toThrow();
    expect(() => validateBundle({ ...sample, recurringItems: [{ ...sample.recurringItems[0], day_of_month: 32 }] })).toThrow();
    expect(() => validateBundle({ ...sample, debts: [{ ...sample.debts[0], start_date: "16/12/2026" }] })).toThrow();
  });

  it("accepts a bundle without user_id on rows", () => {
    const stripped = { ...sample, categories: sample.categories.map((c) => ({ ...c, user_id: undefined })) };
    expect(validateBundle(stripped).categories).toHaveLength(2);
  });
});

describe("cash flags in a bundle", () => {
  it("keeps cash on debts and events and off_balance on transactions", () => {
    const flagged = {
      ...sample,
      debts: sample.debts.map((d) => ({ ...d, cash: true })),
      debtEvents: sample.debtEvents.map((e) => ({ ...e, cash: true })),
      transactions: sample.transactions.map((t) => ({ ...t, off_balance: true })),
    };
    const v = validateBundle(JSON.parse(JSON.stringify(flagged)));
    expect(v.debts[0].cash).toBe(true);
    expect(v.transactions[0].off_balance).toBe(true);
    if (v.debtEvents.length) expect(v.debtEvents[0].cash).toBe(true);
  });
});

describe("budgets and goals in a bundle", () => {
  it("keeps a category budget", () => {
    const v = validateBundle(JSON.parse(JSON.stringify({ ...sample, categories: sample.categories.map((c) => ({ ...c, monthly_budget: 3_000_000 })) })));
    expect(v.categories[0].monthly_budget).toBe(3_000_000);
  });
});

describe("cards in a bundle", () => {
  const CARD = "0b6f1c1e-8888-4888-8888-888888888888";
  const card = { id: CARD, user_id: USER, name: "HSBC", due_day: 10, late_rate_bp: 0, created_at: "2026-12-01T00:00:00Z" };
  const withCards = {
    ...sample,
    cards: [card],
    debts: [{ ...sample.debts[0], direction: "borrowed", person: "HSBC", rate_bp: 0, card_id: CARD, purchase_transaction_id: sample.transactions[0].id }],
  };

  it("a backup from before cards (no cards key, debts without the new fields) still validates", () => {
    const v = validateBundle(sample);
    expect(v.cards).toBeUndefined();
    expect(v.debts[0].card_id).toBeUndefined();
  });

  it("accepts cards and card-linked debts", () => {
    const v = validateBundle(JSON.parse(JSON.stringify(withCards)));
    expect(v.cards).toHaveLength(1);
    expect(v.debts[0].card_id).toBe(CARD);
  });

  it("rejects a card with due_day 32", () => {
    expect(() => validateBundle({ ...withCards, cards: [{ ...card, due_day: 32 }] })).toThrow();
    expect(() => validateBundle({ ...withCards, cards: [{ ...card, name: "x".repeat(41) }] })).toThrow();
  });
});

describe("wallets in a bundle", () => {
  const W_ACCOUNT = "0b6f1c1e-6666-4666-8666-666666666666";
  const W_SAVINGS = "0b6f1c1e-7777-4777-8777-777777777777";
  const withWallets: ExportBundle = {
    ...sample,
    wallets: [
      { id: W_ACCOUNT, user_id: USER, kind: "account", name: "Tài khoản", opening_balance: -250000, opened_on: "2026-12-01", created_at: "2026-12-01T00:00:00Z" },
      { id: W_SAVINGS, user_id: USER, kind: "savings", name: "Tiết kiệm", opening_balance: 30000000, opened_on: "2026-12-01", created_at: "2026-12-01T00:00:00Z" },
    ],
    savingsMoves: [
      { id: "0b6f1c1e-8888-4888-8888-888888888888", user_id: USER, wallet_id: W_SAVINGS, direction: "withdraw", amount: 3000000, occurred_on: "2026-12-10", note: "Rút ruột", created_at: "2026-12-10T00:00:00Z" },
    ],
  };

  it("round-trips, and an older bundle without them stays valid (version 1)", () => {
    expect(validateBundle(JSON.parse(JSON.stringify(withWallets)))).toEqual(withWallets);
    expect(validateBundle(sample).wallets).toBeUndefined();
    expect(validateBundle(sample).savingsMoves).toBeUndefined();
  });

  it("rejects bad wallets and moves", () => {
    const w = withWallets.wallets!;
    const m = withWallets.savingsMoves!;
    expect(() => validateBundle({ ...withWallets, wallets: [{ ...w[0], kind: "cash" }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, wallets: [{ ...w[0], opening_balance: 1.5 }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, wallets: [{ ...w[0], name: " " }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, wallets: [{ ...w[0], name: "x".repeat(41) }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, wallets: [{ ...w[0], opened_on: "01/12/2026" }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, savingsMoves: [{ ...m[0], amount: 0 }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, savingsMoves: [{ ...m[0], amount: 2.5 }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, savingsMoves: [{ ...m[0], direction: "transfer" }] })).toThrow();
    expect(() => validateBundle({ ...withWallets, savingsMoves: [{ ...m[0], note: "n".repeat(301) }] })).toThrow();
  });

  it("is sent to the RPC as is", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    await restoreBundle({ rpc } as never, USER, withWallets);
    expect(rpc).toHaveBeenCalledWith("restore_bundle", { p_bundle: withWallets });
  });

  it("an export taken before the wallet tables exist has no wallets key instead of failing", async () => {
    const q = (rows: unknown[], error: { message: string } | null = null) => {
      const r: Record<string, unknown> = {};
      for (const k of ["select", "order", "eq"]) r[k] = () => r;
      r.range = () => Promise.resolve({ data: error ? null : rows, error });
      r.maybeSingle = () => Promise.resolve({ data: { monthly_budget: null }, error: null });
      return r;
    };
    const missing = { message: "Could not find the table 'public.wallets' in the schema cache" };
    const client = { from: (t: string) => q([], t === "wallets" || t === "savings_moves" ? missing : null) } as never;
    const bundle = await buildExport(client, USER);
    expect("wallets" in bundle).toBe(false);
    expect("savingsMoves" in bundle).toBe(false);
  });
});

describe("restoreBundle", () => {
  it("validates, then sends the bundle to the restore_bundle RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    await restoreBundle({ rpc } as never, USER, sample);
    expect(rpc).toHaveBeenCalledWith("restore_bundle", { p_bundle: sample });
  });

  it("throws on an RPC error and never calls it with an invalid bundle", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "boom", code: "23503" } });
    await expect(restoreBundle({ rpc } as never, USER, sample)).rejects.toThrow();
    rpc.mockClear();
    await expect(restoreBundle({ rpc } as never, USER, { ...sample, version: 2 } as never)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("buildExport", () => {
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const row = (user_id: string, n: number) => ({ id: `${user_id.slice(0, 8)}-${n}`, user_id, created_at: "2026-01-01T00:00:00Z" });
  const tables: Record<string, Record<string, unknown>[]> = {
    profiles: [
      { user_id: A, monthly_budget: 111 },
      { user_id: B, monthly_budget: 222 },
    ],
    categories: [row(A, 1), row(B, 1), row(B, 2)],
    transactions: [row(B, 3), row(A, 2), row(B, 4)],
    debts: [row(B, 5), row(A, 3)],
    debt_events: [row(A, 4), row(B, 6)],
    recurring_items: [row(B, 7), row(A, 5)],
    wallets: [row(A, 6), row(B, 8)],
    savings_moves: [row(B, 9), row(A, 7), row(A, 8)],
    cards: [row(B, 10), row(A, 9)],
  };

  /** Like the service-role client: no RLS, a query returns every account's rows unless it filters. */
  function noRlsClient() {
    const from = (table: string) => {
      let rows = tables[table];
      const q = {
        select: () => q,
        order: () => q,
        eq: (col: string, value: unknown) => {
          rows = rows.filter((r) => r[col] === value);
          return q;
        },
        range: (a: number, b: number) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
        maybeSingle: () =>
          Promise.resolve(rows.length > 1 ? { data: null, error: { message: "multiple rows" } } : { data: rows[0] ?? null, error: null }),
      };
      return q;
    };
    return { from } as unknown as Parameters<typeof buildExport>[0];
  }

  it("filters every table by user_id itself, so a bundle for A holds no row of B even without RLS", async () => {
    const bundle = await buildExport(noRlsClient(), A);
    expect(bundle.profile.monthly_budget).toBe(111);
    const rows = [
      ...bundle.categories,
      ...bundle.transactions,
      ...bundle.debts,
      ...bundle.debtEvents,
      ...bundle.recurringItems,
      ...(bundle.wallets ?? []),
      ...(bundle.savingsMoves ?? []),
      ...(bundle.cards ?? []),
    ];
    expect(rows).toHaveLength(9);
    expect(rows.every((r) => r.user_id === A)).toBe(true);
    expect(JSON.stringify(bundle)).not.toContain(B);
  });
});
