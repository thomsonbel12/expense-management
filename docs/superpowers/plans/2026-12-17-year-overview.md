# Year overview (lưới 12 tháng) plan

**Goal:** In Thống kê, add a "Năm" view: year summary plus a 12-month grid, each month showing thu, chi, dư; tapping a month opens the existing month view.

**Owner words:** "thêm 1 cái grid chung chung là tháng 1-12, hiện ra tháng đó thu, chi bao nhiêu rồi dư ra bao nhiêu rồi tổng kết, nhấn vào thì chi tiết hơn giống hiện tại".

## Decisions to confirm with the owner (defaults in bold)

1. Where: **inside Thống kê as a segmented control "Tháng | Năm"** (alternative: a 6th nav tab, rejected: nav already has 5).
2. Main number per tile: **dư (thu − chi)**, with thu and chi small beneath.
3. "Dư" definition: **thu − chi as in the month summary; loans/debts excluded** (same as Vào/Ra today). Recurring expected items are NOT included in past/current tiles.
4. Future months: **dimmed, "—"**. Months without data: "Chưa có giao dịch".
5. Year chosen by URL `?v=nam&y=2026` (deep-linkable), default stays the month view.

## Data

- One paged `readAll` of the user's transactions for the year (`occurred_on` between YYYY-01-01 and YYYY-12-31, ordered, RLS). Typical year is a few thousand rows, so paging is required (1000-row cap).
- Pure helper `yearOverview(txns, year)` in `src/lib/stats.ts` (or `year.ts`) built on `monthSummary`: returns `months: {month, income, expense, leftover, hasData}[12]` plus `totals`. No change to any money or interest math.

## Tasks

### Task 1: helper and tests
- Create `yearOverview` and unit tests: empty year, partial year, negative month, loans excluded (they are not Txn rows, assert totals equal `monthSummary` sums), 31 Dec and 1 Jan boundary rows, leftover = income − expense.

### Task 2: Năm view UI
- `thong-ke/page.tsx`: read `v` and `y` (reject years outside 2000-2099 like `monthParam`), branch to a new `YearOverview` server component (`src/components/YearOverview.tsx`) and a small segmented control (`src/components/ViewSwitch.tsx`).
- Layout: year switcher (prev/next, same style as `MonthStrip`), one `.glass-list` year summary (Tổng thu, Tổng chi, Dư cả năm), then one `.glass-list` container holding a 2-column grid of 12 tile links to `/thong-ke?m=YYYY-MM`. One blur layer only; tiles are plain.
- Tile: "Tháng N" label, dư via `<Money>` (positive tinted `text-vao`, negative `text-ra-warn`), thu and chi small lines. Current month marked with a thin ring; future months dimmed. 44px+ targets, focus ring, tabular numbers.
- `loading.tsx` skeleton for the Năm layout.

### Task 3: e2e, docs, demo
- e2e: smoke flow creates a 35k expense and income; the Năm view totals match; clicking this month's tile lands on `?m=` view. Demo account works.
- DESIGN.md: short note on the year grid rules. Screenshots 390x844 DPR2, light and dark.

## Review focus (inputs most likely to bite)
- Year with more than 1000 transactions (paging).
- 1 Jan and 31 Dec rows land in the right month (VN timezone dates are plain ISO strings).
- Negative months read clearly without relying on colour alone (minus sign + colour).
- 360px width: two columns must not clip long numbers; use the short format (`6,53tr`) in tiles, full amount only in the year summary.
- Switching view or year keeps the other param; invalid `y` falls back to the current year.
- Empty account: friendly empty state, no 0đ wall.

## Verification
tsc, lint, vitest, build, e2e all green; contrast tests unchanged and passing; no new blur layers beyond the two panels.
