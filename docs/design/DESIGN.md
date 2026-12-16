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

## Richness (added after research — keeps the screens from feeling flat)

References looked at: paper-ledger apps that let you write lines directly (Yurit Budget, BillNote), text-first entry (Purple Ledger), and fintech concepts that use vivid charts on light content plus gentle contextual nudges.

1. **Category tints from the note family.** Each category gets a tint used for its icon circle (12% tint background + full-color icon) and its chart slice/bar:
   | Tint | Hex | Note | Categories |
   |---|---|---|---|
   | `t-tim` | `#5B3FA0` | mực tím | Ăn uống, Lương |
   | `t-500k` | `#2A8FA8` | 500k cyan | Đi lại, Lãi tiết kiệm |
   | `t-50k` | `#A0457A` | 50k pink-purple | Mua sắm, Thưởng |
   | `t-10k` | `#B07A2A` | 10k ochre | Nhà ở, Điện nước |
   | `t-100k` | `#2E7D5B` | 100k green | Gia đình, Lãi cho mượn |
   | `t-20k` | `#1F6E8C` | 20k blue | Sức khoẻ, Học tập, Lãi đi vay |
   | `t-ink` | `#667085` | — | Giải trí, Khác, custom categories |
   Text on tints stays `ink`; tint colors are for icons, bars and slices only (check 3:1 for graphical objects).
2. **The "Đã ghi" stamp.** When an entry is saved, the new row shows a small rotated (−6°) outlined stamp "Đã ghi" in `tim` for ~900ms that fades out, like a teacher's stamp in a notebook. This is the second and last motion moment (with the bottom sheet). Disabled under `prefers-reduced-motion`.
3. **Line-art empty states.** Each screen's empty state has a small inline SVG drawn in 1.5px `ink` strokes with one `tim` accent (home: open notebook + pen; Lịch: calendar page; Thống kê: three bars; Sổ nợ: two hands passing a note). 96px tall, left-aligned above the empty-state sentence.
4. **Calendar heat.** Day cells get a `tim` background at 0/6/12/20/30% opacity by expense quantile of the month, so heavy days are visible at a glance.
5. **One insight line on Thống kê.** A single plain sentence above the charts comparing this month with last ("Tháng này chi ít hơn tháng trước 12%." / "… nhiều hơn …"), computed from `monthlyTotals`. No nudges or popups elsewhere.
6. **Handwritten touch, sparingly.** The confirm sheet shows the parsed original text the user typed in `muted` italic under the fields ("bạn gõ: trà sữa 35k"), so it reads like a note next to the ledger line.

## Backgrounds (credit)

The day and night forest backgrounds (`public/scenes/day.webp`, `public/scenes/night.webp`, 576x1024) were supplied by the project owner. The generated `day.svg` / `night.svg` (from `scripts/make-scenes.py`) stay underneath as a fallback until the image loads. A soft scrim (`--hero-scrim`, `.scene-scrim`) sits under the hero text only, so the title and amount keep 4.5:1 on the art; sampled art colors and the contrast checks are in `src/lib/contrast.test.ts`.

## Glass surfaces (liquid glass)

Three kinds, all tokens in `globals.css` (`.glass`, `.glass-strong`, `.glass-list`); no raw color in components.

- **See-through by design.** Panel fills are .28 to .38 white (light) and .32 to .42 navy (dark, list .4), never above .5, so the animals, trees and flowers of the scene show through. Panels blur lightly (8px) and floating surfaces (nav, entry bar, sheets, login) blur 20px, so list text behind them turns to haze. Every panel also runs `saturate(var(--glass-saturate)) brightness(var(--glass-brightness))` on its backdrop.
- **Readability is measured on the real art.** Dark glass dims its backdrop hard (`brightness(.4)`; light glass `brightness(1.08)`), fills stay thin, and `--muted`, `--tim-text`, `--ra-warn` (dark) and `--no` (light) were tuned so every text token keeps at least 4.65:1 (4.5 plus headroom) on `.glass-list` over every filtered art pixel (`src/lib/contrast.test.ts`: decode the webp, blur, saturate, brightness, fill, sheen, glow, take the luminance extremes after filtering) and on real rendered glyph rings in Chromium at 13/15/17px, both themes, 5 offsets (`e2e/glass-contrast.spec.ts`). The text halo (`--glass-halo`, `text-shadow`) is only a small bonus (about .1 to .4 effective) and is not counted in any proof. Small text that sits straight on the art (hero caption, back link, login tagline) gets a `.hero-chip`, tested against the hero's true min/max pixel.
- **Liquid edge, on every engine.** A bright rim top-left and a dim one bottom-right (inset shadows, `--glass-rim-*`), a soft inner glow bottom-right (`--glass-glow`) and a faint diagonal sheen (`--glass-sheen-a/b`) inside the surface. A mask-based gradient border was not used: it needs a pseudo-element, which scrolls with a dialog's content.
- **Fallbacks.** No `backdrop-filter`, `prefers-reduced-transparency`, and `html.no-glass` turn the fill into the solid `card` colour and keep the lit edge.
- **Refraction, progressive.** `.glass-refract` (nav pill and entry bar only, never a panel with money) bends the art at its edge through the SVG filter in `LiquidGlass.tsx`. It is enabled by a feature test (Chromium, re-checked when the pixel density changes, switched on at 1x only) through `html.has-refraction`; Safari and Firefox keep plain frosted glass.
- **Sheets** end in a soft fade to the card colour (`.sheet-body`), not a hard band.
