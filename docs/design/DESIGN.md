# Ví Hiểu Ý — Design direction

Binding for every UI task. When this file and a plan task disagree on looks, this file wins; on behavior, the spec and plan win.

## Idea

A Vietnamese money diary — *sổ thu chi* — written in **mực tím** (the purple ink every Vietnamese student wrote with) on **giấy ô ly** (the 4-line school grid paper). Colors for money come from the **polymer đồng notes** people hold every day. It should feel personal and Vietnamese, not like a Western fintech dashboard.

**The one bold thing:** the ô ly grid texture behind the top header block of each screen (month + big amount). Everything else stays quiet: white cards, ink text, generous spacing.

## Tokens

| Token | Hex | Use |
|---|---|---|
| `ink` | `#1B2340` | body text, expense amounts, icons |
| `tim` (mực tím) | `#5B3FA0` | primary actions, active nav, links, focus ring, brand mark |
| `tim-soft` | `#EEE9F8` | selected chips, primary button hover background on light surfaces |
| `giay` (paper) | `#F4F6F8` | app background (cool, not cream) |
| `card` | `#FFFFFF` | list rows, sheets, cards |
| `line` | `#E1E5EC` | dividers, input borders |
| `oly` | `#C9D3E6` / `#E9C9D8` | ô ly grid: blue horizontal lines, one pink margin line (see below) |
| `vao` (tiền vào, 100k note green) | `#2E7D5B` | income amounts `+12.000.000đ`, budget OK |
| `ra-warn` (200k note brown-red) | `#B4472F` | budget over, OVERPAY / error text — **not** for ordinary expenses |
| `no` (sổ nợ, 20k note blue) | `#1F6E8C` | debt amounts, lending badges |
| `muted` | `#667085` | secondary text (≥ 4.5:1 on white) |

Expenses are shown in `ink` with a leading minus `−35.000đ` (U+2212). Red is reserved for warnings so a normal day does not look alarming.

Expose these as CSS variables in `globals.css` and as Tailwind theme colors (`bg-giay`, `text-tim`, `text-vao`, …). Components never use raw hex.

### Ô ly texture (header block only)

```css
.oly {
  background-color: #FBFCFE;
  background-image:
    linear-gradient(to right, transparent 27px, #E9C9D8 27px, #E9C9D8 28px, transparent 28px), /* margin line */
    repeating-linear-gradient(to bottom, transparent 0 7px, #C9D3E6 7px 8px);                /* 8px ruled lines */
}
```
Every 4th line slightly darker is optional. Keep contrast of text on it ≥ 4.5:1.

## Type

- One family: **Be Vietnam Pro** (designed for Vietnamese diacritics) via `next/font/google`, weights 400/500/600/700, subsets `latin`, `vietnamese`.
- All money uses `font-variant-numeric: tabular-nums` (`tabular-nums` class) so columns align.
- Scale (px): 13 caption · 15 body · 17 row title · 20 section title · 28 screen title · 40 hero amount (700, letter-spacing −0.02em).
- Sentence case everywhere. No ALL-CAPS labels, no eyebrow labels, no middle-dot meta strings, no arrows appended to buttons.

## Layout

```
┌───────────── 390 ─────────────┐
│ ░ô ly░ Tháng 12               │  ← header block with grid texture
│ ░░░░░  −6.600.000đ            │     hero amount (40px)
│ ░░░░░  ▓▓▓▓▓▓▓▓░░ 83% ngân sách│
├───────────────────────────────┤
│ Hôm nay                        │  ← day group heading (15/600, muted)
│ [icon] Trà sữa      −35.000đ  │  ← row: 56px min height, hairline divider
│ [icon] Đổ xăng      −50.000đ  │
├───────────────────────────────┤
│ [ gõ: "trà sữa 35k"…    ][📷] │  ← entry bar, sits above nav, white, shadow up
│  Trang chính  Lịch  …  Cài đặt│  ← bottom nav, lucide icons + labels
└───────────────────────────────┘
```

- Left-aligned text; amounts right-aligned in rows.
- Corner radius by hierarchy: sheets/cards 16px, inputs/buttons 12px, chips 999px. Not one radius for everything.
- Shadows only on floating things (entry bar, bottom sheet): `0 -4px 16px rgba(27,35,64,.08)`.
- Touch targets ≥ 44×44px; nav items ≥ 48px tall; safe-area padding at the bottom (`env(safe-area-inset-bottom)`).
- The confirm card is a **bottom sheet** sliding up over the list (the one motion moment, 220ms ease-out; respect `prefers-reduced-motion`).

## Icons

`lucide-react` everywhere (no emoji in UI chrome). Category icons map from `system_key`: an_uong→Utensils, di_lai→Fuel, mua_sam→ShoppingCart, nha_o→Home, dien_nuoc→Lightbulb, gia_dinh→Users, giai_tri→Gamepad2, suc_khoe→Pill, hoc_tap→BookOpen, lai_di_vay→Percent, khac_chi→Package, luong→Wallet, lai_tiet_kiem→PiggyBank, lai_cho_muon→HandCoins, thuong→Gift, khac_thu→Plus. Custom categories without a key: first letter in a `tim-soft` circle.

Nav: Trang chính→House, Lịch→CalendarDays, Thống kê→ChartPie, Sổ nợ→NotebookPen, Cài đặt→Settings.

## Copy

Plain Vietnamese, the user's words: "Lưu", "Huỷ", "Ghi trả nợ", "Đã lưu". Buttons say what happens. Errors say what happened and what to do ("Tuấn chỉ còn nợ 1.540.000đ"). Empty states invite action ("Chưa có khoản nào hôm nay. Gõ thử \"cà phê 25k\" ở ô bên dưới.").

## Quality floor

Visible focus ring (2px `tim`, 2px offset), contrast ≥ 4.5:1, `prefers-reduced-motion` respected, no horizontal scroll at 360px, works at 1024px+ by centering a 480px column.
