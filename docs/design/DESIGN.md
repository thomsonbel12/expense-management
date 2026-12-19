# Ví Hiểu Ý — Design direction: Ledger

Binding for every UI task. When this file and a plan task disagree on looks, this file wins; on behavior, the spec and plan win. Ledger replaced the earlier glass-over-forest look entirely (the scene art, glass surfaces, refraction and category tints are gone, with no setting to bring them back). The older specs and plans under `docs/superpowers/` describe that history; they are not the current design.

## Idea

A Vietnamese money diary, *sổ thu chi*, set as **a printed ledger**: ivory paper (or a near-black night page), ink, hairline rules and one vermilion accent, under a navy band that carries the month's balance on Trang chính. The figures are the decoration, with a little colour to help the eye: income in green, each category in its own pigment. Structure comes from rules and whitespace, not from cards, panels or shadows.

**The one bold thing:** the numbers. The balance is a big light serif figure with a small raised đ; every other amount is set in a mono face, tabular, so columns of money line up like a ledger's.

Dark is the identity (the theme the app is shown in first); light is the same page on ivory ledger paper. Both follow Cài đặt → Giao diện (Sáng / Tối / Theo máy).

## Tokens

All colours are CSS variables in `src/app/globals.css` (`:root` light, `[data-theme="dark"]` dark), exposed as Tailwind colours (`bg-paper`, `text-muted`, `border-rule`, …). Components never use raw hex. `src/lib/theme-tokens.ts` holds the same values for the status-bar colour and the contrast test, which also checks the two files agree.

| Token | Light | Dark | Use |
|---|---|---|---|
| `paper` | `#F3ECDC` | `#0C0C0B` | the page; html background, theme-color, manifest |
| `raised` | `#F8F3E8` | `#161615` | sheets and the chart tooltip, the only lifted surfaces |
| `ink` | `#231D15` | `#ECE8DF` | text, debt amounts, bars, selected segments |
| `muted` | `#5F5445` | `#9C988E` | secondary text, labels, the đ of an amount, glyphs |
| `rule` | `#DCCFB4` | `#2B2A27` | hairlines between rows and sections; skeleton bars |
| `rule-strong` | `#85765C` | `#6A675F` | lines that carry meaning: field underlines, outlined buttons, switch off |
| `accent` | `#C2380F` | `#FF5B2E` | vermilion fills: primary button, send/camera, active-tab tick, today tick |
| `on-accent` | `#FFFFFF` | `#0C0C0B` | text on an `accent` fill |
| `accent-text` | `#A9300B` | `#FF7A55` | vermilion as text: links, losses, errors, focus ring, "Kiểm tra lại" |
| `accent-wash` | `#EFDCCB` | `#2A1611` | the selected day in Lịch, row hover |
| `gain` | `#17663F` | `#5CC48A` | income amounts (`text-gain`) |
| `meter` | `#231D15` | `#ECE8DF` | the budget meter fill while under 80% |

**The navy band.** Every screen's title sits in `.band` (`ScreenHeader`, and `SkeletonTitle` while loading); on Trang chính there is no separate title, the hero ("Số dư tháng 12", an `h1`) is the band. `.band` which swaps in the `band-*` tokens for `paper`, `raised`, `ink`, `muted`, `rule`, `rule-strong`, `accent`, `accent-text`, `accent-wash`, `gain` and `meter`, so the components inside need no band-specific classes. Light: `band-paper` `#1E2B45` (xanh than), `band-ink` `#F3EFE6`, `band-muted` `#B4BFD2`, `band-gain` `#F5C07A` (Vào in gold), `band-meter` `#E9B949`. Dark: `band-paper` `#141D31`, the rest in `theme-tokens.ts`.

**Category colours.** Every category has a glyph and one of 12 pigments (`lib/category-look.ts`). The user picks both in Cài đặt → Danh mục (stored in `categories.icon` as `"<glyph>:<pigment>"`); unpicked, a system category keeps its default (an_uong red, di_lai blue, hoc_tap olive, …) and a custom one gets a pigment hashed from its id, so it never changes between loads, and its serif initial. The glyph is drawn in `cat-<pigment>` on a 32px tile of `cat-<pigment>-wash` (6px corners); its bars in Thống kê and the budget meters take the same pigment (a budget near or over its limit turns `accent`).

**Money in and out.** Expense amounts (rows, day totals, Ra, Đang nợ) are `accent-text`, income is `gain`, debt stays `ink`; the sign (`+`, a true `−`) still says which, so colour is never the only cue. A loss (negative surplus, over budget) is `accent-text` too. Under the Vào / Ra / Còn strip (Lịch, Thống kê) a 4px rule splits `gain` against `accent` by Vào and Ra; calendar cells show −chi in `accent-text` and +thu in `gain`. The hero carries a "Cháy ví" tag when the month is below zero and a `Flame` with the logging streak (days in a row with an entry, `lib/streak.ts`) once it is 2 or more. Thống kê "Theo nhóm" switches Chi tiêu / Thu nhập over an SVG ring of category colours with the total in the middle.

**Grain.** A fixed `body::after` with one static SVG noise tile (opacity `.045` light, `.06` dark), rasterised once, no per-frame filter, so it is cheap on mobile GPUs. Hidden under `prefers-reduced-transparency` and `prefers-contrast: more`.

### Contrast proof

`src/lib/contrast.test.ts` checks every token pair exactly (every surface is a solid token, nothing sits on art or glass), in both themes:

- `ink`, `muted`, `accent-text`, `gain` on `paper`, `raised` and `accent-wash`, and their `band-*` twins on the band's surfaces: ≥ 4.5:1 (AA body text).
- each `cat-*` pigment on its wash and on `paper`: ≥ 3:1 (glyphs and bars).
- `rule-strong` and `accent` on the same surfaces: ≥ 3:1 (field lines, outlined controls, the large vermilion figures and ticks).
- `on-accent` on `accent` and `paper` on `ink` (selected segments, toast): ≥ 4.5:1.
- `rule` is decorative only (dividers next to text that already carries the meaning) and is not held to 3:1.

## Type

- **Newsreader** (variable, optical sizes, normal and italic) for words and display figures; **IBM Plex Mono** 400/500 for every other figure and for labels. Both via `next/font/google` with the `vietnamese` subset; loaded in `src/app/fonts.ts` (shared by the root layout and `global-error`). No third family.
- Scale (Tailwind `text-*`): `label` 12 mono, `caption` 14, `body` 16, `figure` 15 mono, `row` 19, `section` 22, `screen` 36, `stat` 44, `hero` 68. Line heights leave room for stacked Vietnamese marks (ặ ỡ ể); check them at every size when changing a font.
- Weights: serif 400 for text and titles, 300 for display figures (`.figure`, opsz 72); mono 400 for figures, 500 for buttons. No bold.
- Italic serif for asides: deltas, captions under rows, empty-day lines, the "bạn gõ" note.
- `.num`: mono, tabular, lining. `.figure`: light serif at display size, tabular. `.cur`: the đ of an amount, .8em muted (inside `.figure`, .42em and raised like a superscript). `Money` and `CountUp` split the đ off only when the value ends with it (the short form `6,53tr` stays whole).
- `.label`: mono 12 muted, sentence case. No ALL CAPS in the app, no middle-dot meta strings.

## Layout

```
┌───────────── 390 ─────────────┐
│ Số dư tháng 12                │  ← .label
│ 5.475.000 ᵈ                   │  ← hero figure, counts up once
│ chi ít hơn 12% so với …       │  ← italic caption
│ ___╱‾‾‾‾•                     │  ← ink sparkline, vermilion dot at today
│ Vào     │ Ra      │ Ngân sách  │  ← three ruled columns, mono figures
│ +12tr   │ −6,5tr  │ 82% ▁▁▁    │
│███████████████████████████████│  ← the navy band (header + hero) ends here
│ Hôm nay                −85k   │  ← sticky mono day line with the day's spend
│───────────────────────────────│
│ ⌂ Trà sữa         −35.000đ    │  ← row: pigment glyph on its tile, serif title, mono amount
│   Ăn uống                     │     italic category
│───────────────────────────────│
│ gõ: "trà sữa 35k"…  [📷]      │  ← entry bar: underlined line on the paper
│───────────────────────────────│
│ ⌂    ▦    ◔    ✎    ⚙         │  ← flush nav, serif labels, vermilion tick on the active tab
└───────────────────────────────┘
```

- Gutters 24px (`px-6`). Rules run gutter to gutter; rows and sections are separated by hairlines, never boxed. Generous vertical space between sections (`pt-8`), tight within them.
- Corners: almost none. `rounded-tag` (2px) for buttons, chips, the toast; `rounded-t-sheet` (12px) for the top of sheets. Circles only for the person initial in Sổ nợ.
- No shadows except the sheet's own drop (`--sheet-shadow`) so it reads as a page lifted over the dim.
- Touch targets ≥ 44×44px (buttons 48px tall, rows ≥ 56px, nav items 56px); safe-area padding top and bottom. At ≥ 481px the 480px column is centred between two hairlines.
- Screens:
  - **Trang chính:** the statement above, an optional due-recurring note (`RecurringBanner`, a vermilion left rule), then the day-grouped list.
  - **Lịch:** month strip (three ruled columns: Vào, Ra, Còn), the month as a ruled 7-column table (serif day numbers, mono figures, a `Repeat` glyph for due fixed items, an ink heat rule at the foot of each cell: ¼ to full width by expense quantile; today has a vermilion tick and number; the selected day an `accent-wash` fill), then the day's list.
  - **Thống kê:** underlined "Tháng | Năm" tabs. Tháng: month strip, the average per day as a stat figure, a ruled pair (change against last month, top category), "Chi theo nhóm" as ruled rows with 2px bars in each category's pigment (custom categories in ink), "6 tháng gần nhất" (Vào vermilion, Ra ink, rule gridlines, mono ticks, square bars). Năm: a ruled statement (Tổng thu, Tổng chi, double rule, Dư cả năm as a stat figure) and the 12 months as a two-column ruled table linking to each month; the current month carries a vermilion tick.
  - **Sổ nợ:** the two totals as a ruled pair, underlined tabs, person rows with an italic initial in a hairline circle; the detail screen has a ruled terms list, a note with a left rule and a ruled history.
  - **Ví** (`/vi`, not a tab; reached from the ruled row under the Trang chính hero, "Tài khoản 12,4tr  Tiết kiệm 30tr", or "Thêm ví tiết kiệm" before any wallet exists, and from Cài đặt → Ví): a back link, then each wallet as a ruled block (mono label, `stat` balance, italic "Bắt đầu … từ …"), the account carrying one quiet line that loans are not counted; a primary "Gửi vào tiết kiệm" and a secondary "Rút từ tiết kiệm" (sheet: Gửi vào | Rút ra segmented control, wallet, amount, date, note, Lưu); a ruled month table (Tháng, Gửi vào, Rút ra, Tiết kiệm ròng; a negative net in `accent-text`, empty months a muted dash, year totals under a double rule, year steps as in Năm); a recent-moves list of ruled rows that open an edit/delete sheet. Balances are computed, never stored (`src/lib/wallets.ts`).
  - **Cài đặt:** serif section titles over a rule with an italic intro; rows are ruled lists; the theme picker and kind choices are outlined segmented controls (selected = `ink` fill, `paper` text); the switch is a small square toggle (vermilion when on).
  - **Login, 404, error, offline:** the same page: the mark (a serif đ over a vermilion rule), a screen title over a rule, one italic line, one primary button. `public/offline.html` is self-contained (inline tokens, system serif and mono, the saved theme read from `localStorage`).

## Components

- **Buttons** (`ui/Button`): mono 14/500, 48px. `primary` vermilion fill; `secondary` outlined in `rule-strong`; `ghost` vermilion underlined text; `danger` outlined vermilion. One primary per screen or sheet.
- **Fields** (`.field`): no box. A `rule-strong` underline that turns vermilion (2px) on focus. Uncertain parsed fields in the confirm card carry `data-check`, which draws the vermilion line before focus, next to a "Kiểm tra lại" label. Labels above fields are `.label`.
- **Tabs**: mono or serif labels on a rule; the active one gets a 2px vermilion underline.
- **Sheets** (`Sheet`, `ConfirmCard`): a `raised` page with a rule on its top edge, a 2px grabber, a 26px serif title, 24px gutters. The confirm card shows the amount as a big light figure, the parsed note in italic, and the month's surplus after the entry as a ruled mono line (vermilion if it turns negative).
- **Icons**: `lucide-react`, 18–20px, stroke 1.25 (1.5 for the active nav icon and category glyphs), `muted`; category glyphs sit on their pigment tile (see Category colours). Category map from `system_key`: an_uong→Utensils, di_lai→Fuel, mua_sam→ShoppingCart, nha_o→Home, dien_nuoc→Lightbulb, gia_dinh→Users, giai_tri→Gamepad2, suc_khoe→Pill, hoc_tap→BookOpen, lai_di_vay→Percent, khac_chi→Package, luong→Wallet, lai_tiet_kiem→PiggyBank, lai_cho_muon→HandCoins, thuong→Gift, khac_thu→Plus. Custom categories: their first letter in serif italic. Nav: Trang chính→House, Lịch→CalendarDays, Thống kê→ChartPie, Sổ nợ→NotebookPen, Cài đặt→Settings.
- **Empty states** (`ui/EmptyState`): a 64px line drawing in 1.25 ink strokes with one vermilion stroke, a serif title, one italic sentence. No panel behind.
- **Skeletons** (`ui/Skeleton`, every `loading.tsx`): the screen's ruled layout with thin `rule`-coloured bars that pulse softly.
- **Cards (Thẻ & trả sau)**: in Sổ nợ, between the two totals and the tabs, a serif section title on a rule with a ghost "Thêm thẻ" on the right; one ruled row per card (name in serif, owed in mono `debt` money or "hết nợ", "hạn dd/mm" `.label`, chevron). No cards: a ghost link "Thêm thẻ tín dụng hoặc ví trả sau". The card page puts the name and what is owed on the band, then a ruled "Hạn kế tiếp" line, primary "Trả thẻ", secondary "Ghi lãi / phí", ghost "Sửa thẻ" / "Xoá thẻ", and two ruled lists (Món còn nợ, Lịch sử trả). Card purchases are hidden from the Đi mượn tab.
- **Trả bằng**: in the confirm card, for expenses only and only when a card exists, a field under Danh mục: "Tài khoản" or a card. A purchase the card has paid on shows the field, amount and date disabled, with the reason in `muted`. In lists, such a row's italic aside reads "bằng {thẻ}".
- **Card reminder**: under the fixed-item prompts on Trang chính, same ruled block with a vermilion left rule: "{thẻ} đến hạn dd/mm: {số tiền}", primary "Trả" (opens Trả thẻ) and ghost "Để sau". Shown from 3 days before the due date through it. Lịch marks a card's due day with an 11px `CreditCard` glyph next to the `Repeat` one.
- **"Đã ghi" stamp**: a freshly saved row shows an outlined vermilion mono stamp at −4° for ~900ms.

## Motion

Purposeful and short. Press: `.press` scales to .97 in 160ms (rows `.press-soft`, .995). The balance counts up once per mount (600ms). Sheets slide up in 240ms and follow the finger while dragged. Nav tab switches cross-fade (View Transitions API where available). Skeletons pulse. Under `prefers-reduced-motion` all of it stops (the stamp is hidden, the count-up shows the final figure).

## Sheet gesture and scroll lock

Bottom sheets (`Sheet`, `ConfirmCard`) close by dragging the handle or title down, or the body when it is scrolled to the top; `useSheetDrag` owns this. A drag past a quarter of the sheet's height, or a fast flick down, closes it; a shorter one springs back. While a save is pending the sheet springs back and never closes.
The sheet follows the finger with `transform` only, and the dim fades with it through `--sheet-drag` on the backdrop's opacity. While a sheet is open the page behind is pinned (`html.sheet-open`, body fixed at its scroll offset) and the sheet has `overscroll-behavior: contain`; the offset is restored on close.

## Copy

Plain Vietnamese, the user's words: "Lưu", "Huỷ", "Ghi trả nợ", "Đã lưu". Buttons say what happens. Errors say what happened and what to do ("Tuấn chỉ còn nợ 1.540.000đ"). Empty states invite action ("Chưa có khoản nào hôm nay. Gõ thử \"cà phê 25k\" ở ô bên dưới.").

## Quality floor

Visible focus ring everywhere (2px `accent-text`, 2px offset; fields use their vermilion underline), contrast as proven above, 44px targets, `prefers-reduced-motion` respected, Vietnamese marks unclipped in both faces at every size, no horizontal scroll at 360px, works at 1024px+ by centring the 480px column.
