# Thẻ & trả sau Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Credit cards and pay-later wallets in Sổ nợ: one-step card purchases, card payments, due-date reminders, and an account balance that drops when the card is paid (choice B).

**Architecture:** A `cards` table; each card purchase is a borrowed `debts` row with `card_id` and `purchase_transaction_id`, written in the same `commit_entry` call as its expense. Payments reuse the debt engine (`allocatePayment`/`splitPayment`) narrowed to the card's debts. `accountBalance` skips card-paid expenses and subtracts the principal of payments on purchase-linked debts.

**Tech Stack:** Next.js (App Router, server actions), Supabase Postgres + RLS, zod, Vitest + Testing Library, Playwright, Tailwind v4 tokens from `docs/design/DESIGN.md`.

**Spec:** `docs/superpowers/specs/2026-12-17-the-tra-sau-design.md`

## Global Constraints

- Schema change is `supabase/migrations/0008_cards.sql`; it runs automatically on the Production build (`scripts/migrate.mjs`), must not change existing rows, and leaves both new `debts` columns null.
- Every new table: `user_id uuid not null default auth.uid()`, RLS by `user_id`, `unique (id, user_id)`, composite FKs `(x_id, user_id)`, added to the `supabase_realtime` publication (pattern: 0007).
- Card name 1–40 chars, unique per user case-insensitively (`lower(btrim(name))`). `due_day` int 1–31 or null. `late_rate_bp` int ≥ 0, default 0, per month (same unit as `debts.rate_bp`).
- Card purchase and its debt are written in one `commit_entry` call.
- Reminder window: from 3 days before the due date through the due date, only when owed > 0 and `due_day` is set.
- Copy (Vietnamese, exact): section title "Thẻ & trả sau"; field "Trả bằng"; default option "Tài khoản"; row aside "bằng {tên thẻ}"; buttons "Thêm thẻ", "Trả thẻ", "Ghi lãi / phí", "Sửa thẻ", "Xoá thẻ"; reminder "{tên} đến hạn {dd/mm}: {số tiền}"; attach prompt "Gắn {n} khoản nợ {tên} đang có vào thẻ này?"; paid-purchase refusal "Món này đã trả một phần qua thẻ {tên}. Xoá lần trả trong thẻ trước."; Ví note "Mua bằng thẻ trừ vào Tài khoản khi bạn trả thẻ; các khoản nợ khác không tính."
- UI only uses tokens (`bg-paper`, `text-muted`, `cat-*`, `.band`…), never raw hex.

## Review Focus

1. `due_day` 29–31 in a short month, and a due date that is today: reminder and "hạn" label must use the clamped date (31 → 28/2, 29/2 in 2028) and still show on the day itself. → Task 2 tests.
2. A typed payment "trả spaylater 500k" (lowercase, extra spaces) must land on the card's debts, oldest first, and lower Tài khoản by its principal. → Task 3 and Task 4 tests.
3. Restoring a backup made before 0008 (no `cards` key, debts without `card_id`) must succeed and leave cards empty. → Task 5 test.
4. Editing amount/date or deleting a card purchase that already has a payment must be refused with the exact copy, without changing any row. → Task 5 tests.
5. Attaching old debts to a card, then paying the card, must not move Tài khoản (old debts have no `purchase_transaction_id`). → Task 4 test.

---

### Task 1: Migration 0008 and database types

**Files:**
- Create: `supabase/migrations/0008_cards.sql`
- Modify: `src/lib/db/types.ts` (regenerate)

**Interfaces:**
- Produces (SQL):
  - table `public.cards (id, user_id, name, due_day, late_rate_bp, created_at)`; unique index on `(user_id, lower(btrim(name)))`.
  - `debts.card_id uuid null` → `(card_id, user_id) references cards (id, user_id) on delete restrict`; check `card_id is null or direction = 'borrowed'`; index `debts_card_idx (card_id)`.
  - `debts.purchase_transaction_id uuid null unique` → `(purchase_transaction_id, user_id) references transactions (id, user_id) on delete cascade`.
  - `create or replace function commit_entry(p_plan jsonb)`: same contract as 0002, plus each `debts[]` item may carry `card_id` (uuid) and `purchase_ref` (int index into `transactions[]` of the same plan). Debts with a `purchase_ref` are inserted **after** the plain transactions, with `purchase_transaction_id` set to that transaction's new id. Return value unchanged.
  - `create or replace function restore_bundle(p_bundle jsonb)`: as in 0007, plus deletes `cards` (after debts) and restores `p_bundle -> 'cards'` (before debts) and the two new debt columns when present; a bundle without them restores as before.
  - `reset_demo_user` (0004/0007): also deletes the user's cards after debts.
  - `cards` joins `supabase_realtime`.
- Produces (TS): `Database["public"]["Tables"]["cards"]`, and `card_id`, `purchase_transaction_id` on `debts` Row/Insert/Update.

- [ ] **Step 1:** Write `0008_cards.sql` from the interfaces above; copy the current bodies of `commit_entry` (0002) and `restore_bundle` / `reset_demo_user` (latest versions, 0007) and extend them. Header comment in the style of 0007 (what, why, idempotence).
- [ ] **Step 2:** Apply locally: `npx supabase start` then `npx supabase db reset`. Expected: all 8 migrations apply with no error. If Docker cannot run here, apply with `node scripts/migrate.mjs` against a scratch Postgres (`docker run postgres`) and say which was used.
- [ ] **Step 3:** Check in `psql`: inserting a debt with `card_id` and `direction='lent'` fails; deleting a card that has a debt fails; deleting a transaction deletes the debt pointing at it.
- [ ] **Step 4:** Regenerate types: `npx supabase gen types typescript --local > src/lib/db/types.ts`; run `npx tsc --noEmit`. Expected: no errors.
- [ ] **Step 5:** Commit `supabase/migrations/0008_cards.sql src/lib/db/types.ts` — "Migration 0008: cards, card purchases on debts".

### Task 2: Card logic (pure)

**Files:**
- Create: `src/lib/cards.ts`, `src/lib/cards.test.ts`
- Modify: `src/lib/debt/book.ts`, `src/lib/debt/book.test.ts`, `src/lib/debt/loadDebts.ts`

**Interfaces:**
- Consumes: `snapshot` (`src/lib/debt/debt.ts`), `lastDayOfMonth` (`src/lib/dates.ts`), `StoredDebt`.
- Produces:
  - `type Card = { id: string; name: string; dueDay: number | null; lateRateBp: number; createdAt: string }`
  - `nextDueDate(dueDay: number, today: string): string` — this month's `dueDay` clamped to month end; if before `today`, next month's (clamped).
  - `type CardSummary = Card & { owed: number; nextDue: string | null; openDebtIds: string[] }`
  - `cardSummaries(cards: Card[], debts: StoredDebt[], asOf: string): CardSummary[]` — cards in `createdAt` order; `owed` = sum of `snapshot(...).totalOwed` over the card's open debts.
  - `dueReminders(summaries: CardSummary[], today: string): { cardId: string; name: string; dueDate: string; owed: number }[]` — window per Global Constraints.
  - `StoredDebt` and `BookDebt` gain `cardId: string | null` and `purchaseTransactionId: string | null`; `loadDebts` selects `card_id, purchase_transaction_id`.
  - `bookView`: debts with `cardId` are left out of `borrowed`/`closedBorrowed` but still add to `totalIOwe` while open.

- [ ] **Step 1: Write failing tests** in `src/lib/cards.test.ts`:
  - `nextDueDate(10, "2026-12-17") === "2027-01-10"`; `nextDueDate(17, "2026-12-17") === "2026-12-17"`; `nextDueDate(31, "2027-02-03") === "2027-02-28"`; `nextDueDate(30, "2028-02-01") === "2028-02-29"`; `nextDueDate(31, "2027-04-30") === "2027-04-30"`.
  - `dueReminders`: owed 1_204_384, due day 10, today `2027-01-07` → one item `{ dueDate: "2027-01-10", owed: 1204384 }`; today `2027-01-06` → none; today `2027-01-10` → one; owed 0 → none; `dueDay: null` → none.
  - `cardSummaries`: two open debts of 950_940 and 503_025 on one card → `owed === 1453965`; a closed debt adds nothing; a debt of another card is not counted.
  And in `book.test.ts`: a borrowed debt with `cardId` is absent from `view.borrowed` and present in `view.totalIOwe`.
- [ ] **Step 2:** `npx vitest run src/lib/cards.test.ts src/lib/debt/book.test.ts` — Expected: FAIL (module/exports missing).
- [ ] **Step 3:** Implement the interfaces above.
- [ ] **Step 4:** Same command — Expected: PASS. Then `npx vitest run` — all pass.
- [ ] **Step 5:** Commit — "Card summaries, due dates and reminders".

### Task 3: Planning card purchases and card payments

**Files:**
- Modify: `src/lib/entries/commit.ts`, `src/lib/entries/commit.test.ts`

**Interfaces:**
- Consumes: `Card` (Task 2).
- Produces:
  - `EntryDraft` `transaction` gains `cardId?: string`.
  - `PlannedDebt` gains `card_id?: string; purchase_ref?: number`.
  - `planCommit(draft, openDebts, categoryIds, cards: Pick<Card, "id" | "name">[] = [])` — for `transaction` with `cardId` and `kind === "expense"`: the usual transaction at index 0 plus `debts: [{ direction: "borrowed", person: <card name>, principal: amount, rate_bp: 0, start_date: date, note, card_id, purchase_ref: 0 }]`. Unknown `cardId` → `EntryError("NO_DEBT", "Không tìm thấy thẻ này")`. `cardId` with `kind === "income"` is ignored.
  - `planCardPayment(card: Pick<Card, "name">, cardDebts: OpenDebt[], amount: number, date: string, note: string, categoryIds): CommitPlan` — same allocation, backdating and OVERPAY rules as `planPayment` (message "{tên thẻ} chỉ còn nợ {số}"), over exactly `cardDebts`. Implement by extracting the body of `planPayment` after its person filter into `planPaymentOn(matching, person, direction, draft, categoryIds)` used by both.

- [ ] **Step 1: Write failing tests:** card purchase of 950_940 on 2026-12-17 → one transaction and one debt with `card_id`, `purchase_ref: 0`, `person: "SPaylater"`, `principal: 950940`; income with `cardId` → no debt; unknown card → throws `EntryError`; `planCardPayment` of 1_000_000 over debts 950_940 (older) and 503_025 → events of 950_940 and 49_060 in that order; overpay 2_000_000 → `DebtError` OVERPAY with `owed === 1453965`; typed `debt_payment` "  spaylater " still matches debts named "SPaylater" (Review Focus 2).
- [ ] **Step 2:** `npx vitest run src/lib/entries/commit.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command, then `npx vitest run` — Expected: PASS.
- [ ] **Step 5:** Commit — "Plan card purchases and card payments".

### Task 4: Account balance follows the card (choice B)

**Files:**
- Modify: `src/lib/wallets.ts`, `src/lib/wallets.test.ts`, `src/lib/wallets-data.ts`, `src/app/(app)/page.tsx`, `src/app/(app)/vi/page.tsx` (and any other `accountBalance` caller: `grep -rn accountBalance src`)

**Interfaces:**
- Produces:
  - `Flow` gains `viaCard?: boolean`.
  - `type CardPaymentFlow = { principal: number; occurredOn: string }`
  - `accountBalance(wallet, txns, moves, asOf?, cardPayments: CardPaymentFlow[] = [])` — skips `viaCard` flows; subtracts each card payment's `principal` on/after `openedOn` (and ≤ `asOf`).
  - `loadAccountFlows(supabase, openedOn): Promise<{ flows: Flow[]; cardPayments: CardPaymentFlow[] }>` — `viaCard` for transactions referenced by `debts.purchase_transaction_id`; `cardPayments` from `payment` events of debts whose `purchase_transaction_id` is not null (`principal_part`, `on_date`). Callers updated.
  - Ví note copy per Global Constraints.

- [ ] **Step 1: Write failing tests** in `wallets.test.ts`: opening 10_000_000, expense 950_940 `viaCard` → balance 10_000_000; plus card payment principal 950_940 → 9_049_060; an interest expense (not viaCard) of 20_000 plus payment principal 500_000 → both subtracted once; card payment dated before `openedOn` ignored; no `cardPayments` argument → old behaviour (existing tests unchanged).
- [ ] **Step 2:** `npx vitest run src/lib/wallets.test.ts` — FAIL.
- [ ] **Step 3:** Implement; update callers.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit` — PASS.
- [ ] **Step 5:** Commit — "Tài khoản drops when the card is paid".

### Task 5: Server actions, backup and restore

**Files:**
- Create: `src/app/(app)/so-no/the/actions.ts`, `src/app/(app)/so-no/the/actions.test.ts` (pure helpers only; follow how existing action tests mock Supabase, if any — otherwise test the helpers they call)
- Create: `src/lib/cards-data.ts` — `loadCards(supabase): Promise<Card[]>`, `loadCardLinks(supabase, txnIds: string[]): Promise<Map<string, { cardId: string; cardName: string; paid: boolean }>>`
- Modify: `src/app/(app)/entry-actions.ts`, `src/lib/export.ts`, `src/lib/export.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces (server actions, all `requireUser` + zod, result `{ ok: true } | { ok: false; error: string; owed?: number }`):
  - `createCard({ name, dueDay, lateRatePercent }) → { ok: true; id: string; attachable: number }` — `attachable` = open borrowed debts with `card_id` null and `normalizePerson(person) === normalizePerson(name)`. Duplicate name → "Đã có thẻ tên này".
  - `attachDebts(cardId)` — sets `card_id` on those debts.
  - `updateCard(cardId, { name, dueDay, lateRatePercent })` — rename also sets `person` on all its debts.
  - `deleteCard(cardId)` — refuse when owed > 0 ("Thẻ còn nợ, trả hết trước khi xoá"); else clear `card_id` on its debts, delete card.
  - `payCard(cardId, amount, date, note)` — `planCardPayment` then `commit_entry`.
  - `commitEntry` accepts `cardId` (zod `z.uuid().optional()`), passes `loadCards` result to `planCommit`.
  - `updateTransaction(id, draft & { cardId?: string | null })` and `deleteTransaction(id)`: if the transaction's linked debt has any event → refuse with the paid-purchase copy and change nothing. Otherwise: amount/date/note change → update the debt's `principal`/`start_date`/`note`; card change → delete the old debt and/or insert a new one (`purchase_transaction_id` = this id).
  - Export bundle gains optional `cards` (zod schema per Task 1 columns) and optional `card_id`, `purchase_transaction_id` on debts.

- [ ] **Step 1: Write failing tests** in `export.test.ts`: a bundle without `cards` and with debts lacking the new fields validates (Review Focus 3); a bundle with `cards` validates; a card with `due_day: 32` is rejected. For the refusal rule, extract `purchaseEditBlocked(linkedDebtEventCount: number, change: { amount?: boolean; date?: boolean; card?: boolean; delete?: boolean }): boolean` into `src/lib/cards.ts` and test: events 1 + amount change → true; events 1 + note-only → false; events 0 + delete → false (Review Focus 4).
- [ ] **Step 2:** `npx vitest run src/lib/export.test.ts src/lib/cards.test.ts` — FAIL.
- [ ] **Step 3:** Implement actions, data helpers, export schema.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` — PASS.
- [ ] **Step 5:** Commit — "Card actions; card-aware edit, delete, backup".

### Task 6: "Trả bằng" when entering and editing an expense

**Files:**
- Modify: `src/components/ConfirmCard.tsx`, `src/components/ConfirmCard.test.tsx`, `src/components/EntryBar.tsx`, `src/components/TxnList.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/lich/page.tsx` (every page that renders `TxnList`/`EntryBar`)

**Interfaces:**
- Consumes: `loadCards`, `loadCardLinks` (Task 5), `commitEntry`/`updateTransaction` with `cardId`.
- Produces:
  - `type CardOption = { id: string; name: string }` exported from `ConfirmCard.tsx`; `ConfirmCard`, `EntryBar`, `TxnList` take `cards?: CardOption[]` (default `[]`).
  - `TxnRow` gains `card?: { id: string; name: string; paid: boolean } | null`.
  - In `ConfirmCard`, for `mode === "expense"` and `cards.length > 0`: a "Trả bằng" select under the category row, options "Tài khoản" + cards; editing a row with `card.paid` disables amount, date and "Trả bằng" and shows the paid-purchase copy.
  - In `TxnList`, a card row's italic aside reads "bằng {tên thẻ}" (joined like ", trong Sổ nợ").

- [ ] **Step 1: Write failing tests** in `ConfirmCard.test.tsx`: no cards → no "Trả bằng"; with cards and expense → select with "Tài khoản", "HSBC"; choosing HSBC and saving calls `commitEntry` with `cardId`; income mode hides it; edit of a paid card row has amount disabled and shows the copy.
- [ ] **Step 2:** `npx vitest run src/components/ConfirmCard.test.tsx` — FAIL.
- [ ] **Step 3:** Implement; load cards and card links in the pages.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` — PASS.
- [ ] **Step 5:** Commit — "Trả bằng: pick a card when recording an expense".

### Task 7: Sổ nợ card section, card page and sheets

**Files:**
- Create: `src/components/cards/CardSection.tsx`, `src/components/cards/CardSheet.tsx` (create/edit + attach prompt), `src/components/cards/PayCardSheet.tsx`, `src/app/(app)/so-no/the/[id]/page.tsx`, `src/app/(app)/so-no/the/[id]/loading.tsx`, tests `src/components/cards/CardSection.test.tsx`, `src/components/cards/PayCardSheet.test.tsx`
- Modify: `src/app/(app)/so-no/page.tsx`, `src/components/DebtBook.tsx`, `src/app/(app)/so-no/[id]/page.tsx`

**Interfaces:**
- Consumes: `cardSummaries` (Task 2), card actions (Task 5), `Sheet`, `MoneyInput`, `Button`, `Money`, `ScreenHeader`.
- Produces: `CardSection({ cards: CardSummary[] })`, `PayCardSheet({ card: { id: string; name: string; owed: number }, today: string, onClose })`, `CardSheet({ card?: Card, onClose })`.
- Layout per spec 7.6 and `DESIGN.md`: section label row "Thẻ & trả sau" + ghost "Thêm thẻ"; one ruled row per card (name serif, owed mono, "hạn dd/mm" label when due set, chevron → `/so-no/the/[id]`); empty state ghost link "Thêm thẻ tín dụng hoặc ví trả sau". Card page: title on the band, stat owed, "Hạn kế tiếp dd/mm", primary "Trả thẻ", secondary "Ghi lãi / phí" (opens `ConfirmCard` with category `lai_di_vay` and the card preselected), open items list, payment history, "Sửa thẻ", "Xoá thẻ". Debt page of a card debt shows "Thuộc thẻ {tên}" linking to the card page. Tab counts exclude card debts (already true after Task 2).

- [ ] **Step 1: Write failing tests:** `CardSection` with two cards renders both names, owed amounts and "hạn 10/01" for the one with a due day; with none renders "Thêm thẻ tín dụng hoặc ví trả sau". `PayCardSheet` prefills owed, and submitting calls `payCard(id, amount, date, note)`; an `{ ok: false, owed }` result shows the error.
- [ ] **Step 2:** `npx vitest run src/components/cards` — FAIL.
- [ ] **Step 3:** Implement components and pages.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` — PASS.
- [ ] **Step 5:** Commit — "Sổ nợ: Thẻ & trả sau section and card page".

### Task 8: Reminders on Trang chính and due marks in Lịch

**Files:**
- Create: `src/components/cards/CardDueBanner.tsx`, `src/components/cards/CardDueBanner.test.tsx`
- Modify: `src/app/(app)/page.tsx`, `src/components/MonthGrid.tsx`, `src/app/(app)/lich/page.tsx`

**Interfaces:**
- Consumes: `dueReminders`, `nextDueDate` (Task 2), `PayCardSheet` (Task 7).
- Produces: `CardDueBanner({ items: ReturnType<typeof dueReminders>, today: string })` placed right after `RecurringBanner`, same styling; each item "{tên} đến hạn {dd/mm}: {số tiền}" + button "Trả" opening `PayCardSheet`. `MonthGrid` takes `cardDueDays?: number[]` (day numbers this month) and draws a lucide `CreditCard` glyph beside the `Repeat` glyph slot.

- [ ] **Step 1: Write failing tests:** banner renders the exact copy "HSBC đến hạn 10/01: 1.204.384đ" for one item; "Trả" opens the pay sheet; empty items render nothing.
- [ ] **Step 2:** `npx vitest run src/components/cards/CardDueBanner.test.tsx` — FAIL.
- [ ] **Step 3:** Implement and wire into the two pages.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` — PASS.
- [ ] **Step 5:** Commit — "Card due reminders and Lịch marks".

### Task 9: Demo data, docs and end-to-end test

**Files:**
- Modify: the reset-demo seed (`grep -rn reset_demo_user src` for its builder), `docs/design/DESIGN.md`, `README.md` (Sổ nợ section)
- Create: `e2e/cards.spec.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: demo seed with card "Thẻ tín dụng" (`due_day` 10), two purchases and one payment; DESIGN.md entries for the card section, card page, "Trả bằng", banner; README line on cards.

- [ ] **Step 1:** Write `e2e/cards.spec.ts` (demo login as in `e2e/wallets.spec.ts`): create card "SPaylater" with no due day; record "Giày 950.940" via the confirm card with "Trả bằng: SPaylater" → Trang chính Tài khoản unchanged; Sổ nợ shows SPaylater 950.940đ; pay 950.940 → Tài khoản lower by 950.940; Đi mượn tab does not list the card purchase.
- [ ] **Step 2:** Run `npx playwright test e2e/cards.spec.ts --trace off` against local Supabase — Expected: PASS. If the browser or Supabase cannot run, say so and leave it unrun.
- [ ] **Step 3:** Update the demo seed and docs.
- [ ] **Step 4:** Full check: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build` (build with `SUPABASE_DB_URL` unset so migrations are skipped) — PASS.
- [ ] **Step 5:** Commit — "Cards: demo data, docs, e2e".
