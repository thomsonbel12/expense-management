# Ví Hiểu Ý — Design direction

Binding for every UI task. When this file and a plan task disagree on looks, this file wins; on behavior, the spec and plan win. The full reasoning and mockups are in `docs/superpowers/specs/2026-12-16-glass-theme-design.md` (mockups `docs/design/glass/mock-d.png` day, `mock-e.png` night).

## Idea

A Vietnamese money diary, *sổ thu chi*, set as **frosted glass over an illustrated forest**: a pastel day forest with animals, and a night forest with moon, stars and fireflies. The theme is chosen in Cài đặt: Tự động (follows the phone), Sáng (day) or Tối (night). The purple of **mực tím** (the ink every Vietnamese student wrote with) stays the brand colour, and money colours still come from the **polymer đồng notes** people hold every day. It should feel personal and calm, not like a Western fintech dashboard.

**The one bold thing:** the scene shows through the screen. Panels are thin, see-through glass, so the animals and trees stay visible between and behind the content, while every piece of text is proven readable (see "Glass surfaces").

## Tokens

All colours are CSS variables in `src/app/globals.css` (`:root` for light, `[data-theme="dark"]` for night), exposed as Tailwind colours (`text-tim-text`, `bg-field`, …). `src/lib/theme-tokens.ts` mirrors the values for tests; a test checks every value appears in the stylesheet. Components never use raw hex.

| Token | Light | Dark | Use |
|---|---|---|---|
| `text` / `ink` | `#1B2340` | `#EEF0FF` | body text, expense amounts, icons |
| `muted` | `#4A5268` | `#BAC1DA` | secondary text |
| `tim` | `#5B3FA0` | `#5B3FA0` | fills: primary button, active nav, brand mark. Text on it is `on-tim` |
| `tim-text` | `#5B3FA0` | `#C8BBFF` | links, selected labels, focus ring, accents drawn as text |
| `tim-soft` | `#EEE9F8` | `#2A2150` | selected chip, selected calendar day, stamp |
| `on-tim` / `on-ink` / `on-ra-warn` | `#FFFFFF` / `#FFFFFF` / `#FFFFFF` | `#FFFFFF` / `#0B1230` / `#1B2340` | text on a solid fill; never `text-white` |
| `vao` (100k note green) | `#1F6A47` | `#7FD6A4` | income `+12.000.000đ`, budget fine |
| `ra-warn` (200k note brown-red) | `#9A3A24` | `#FFAB8E` | budget over, errors; not for ordinary expenses |
| `no` (20k note blue) | `#155A76` | `#7CC4E0` | debt amounts |
| `card` | `#FFFFFF` | `#141C3A` | solid surfaces: fallback glass, tooltip, error chips |
| `field` | `rgba(255,255,255,.85)` | `rgba(8,12,28,.5)` | input fill |
| `line` | `#E1E5EC` | `#2B3558` | dividers, progress tracks |
| `sky-top` | `#C9DDBC` | `#15172D` | flat sky colour (html background, theme-color, pages without the scene) |
| `giay` | `#F4F6F8` | `#0B1124` | hover on rows |

Expenses are `ink` with a leading minus `−35.000đ` (U+2212). Red is reserved for warnings so a normal day does not look alarming.

Rules: status text (`ra-warn`, `vao`) never sits directly on `.glass-strong` or on the art. It goes on `.glass-list`, or on a solid `bg-card` chip (error lines inside sheets).

## Backgrounds

The day and night forests (`public/scenes/day.webp`, `night.webp`, 576x1024) were supplied by the project owner. `Scene` is one fixed, bottom-anchored `cover` layer behind everything (never `background-attachment: fixed`); day or night comes from `[data-theme]` in CSS alone, so there is no flash. The generated `day.svg` / `night.svg` (from `scripts/make-scenes.py`) sit under the webp as a fallback until it loads. The upper part of the art is open sky; a soft scrim (`--hero-scrim`, `.scene-scrim`) sits under the hero text only. Pages that do not mount `Scene` (global error, 404, offline) show the flat `sky-top` colour, with their text on one glass panel.

## Glass surfaces (liquid glass)

Three surfaces only, all tokens in `globals.css`. **Never invent another translucent fill**; if a new kind of surface is needed, add it to `contrast.test.ts` first.

| Class | Fill (light / dark) | Blur | Use |
|---|---|---|---|
| `.glass` | `.28` white / `.32` navy | 8px | reserved for open-sky panels without small text; currently unused (text and muted only) |
| `.glass-strong` | `.38` / `.42` | 20px | floating and modal surfaces: nav pill, entry bar, sheets, login panel |
| `.glass-list` | `.32` / `.40` | 8px | every panel with money or small text: lists, calendar, charts, debts, settings sections, cards |

- **See-through by design.** Fills never exceed .5. Light backdrop `saturate(1.5) brightness(1.08)`; dark `saturate(1.5) brightness(.4)`. Panels blur lightly (8px) so animals and trees stay recognisable; floating surfaces blur 20px so list text behind them turns to haze.
- **Liquid edge, on every engine.** A bright rim top-left and a dim one bottom-right (inset shadows, `--glass-rim-hi/lo`), a soft inner glow bottom-right (`--glass-glow`), a faint diagonal sheen (`--glass-sheen-a/b`), a 1px edge (`--glass-edge`, `rgba(255,255,255,.8)` light / `.16` dark). A mask-based gradient border was not used: it needs a pseudo-element, which scrolls with a dialog's content.
- **Fallbacks.** No `backdrop-filter`, `prefers-reduced-transparency`, and `html.no-glass` (test hook) turn the fill into the solid `card` colour and keep the lit edge.
- **Refraction, progressive.** `.glass-refract` (nav pill and entry bar only, never a panel with money) bends the art at its edge through the SVG filter in `LiquidGlass.tsx`. `html.has-refraction` is set by a feature test (Chromium, 1x density, re-checked when the density changes). Safari and Firefox keep plain frosted glass.
- **Sheets** end in a soft fade to the card colour (`.sheet-body`), not a hard band.
- **Small text straight on the art** (hero caption, back link, login tagline) gets a `.hero-chip` behind it.

### Contrast proof

- `src/lib/contrast.test.ts` measures on the real art: it decodes the webp, blurs like the backdrop (8px or 20px), applies the CSS `saturate()` and `brightness()` per pixel, then fill, sheen and glow, and takes the luminance extremes after filtering. Threshold **4.65** (4.5 plus headroom). `.glass-list` must pass for every text token (`text`, `muted`, `tim-text`, `vao`, `ra-warn`, `no`) anywhere below the hero; `.glass-strong` for `text`, `muted`, `tim-text`; `.glass` for `text`, `muted` in the open middle. Also tested: input fill over a sheet, `tim-text` on `tim-soft`, `on-tim` on `tim`, the solid fallback card, the hero text under the scrim at true min/max pixels, and `.hero-chip`.
- `e2e/glass-contrast.spec.ts` renders `.glass-list` over the real Scene in Chromium at 13/15/17px, both themes, 5 offsets, and checks the local contrast of real glyph strokes (minimum measured 5.2 light, 7.0 dark).
- The text halo (`--glass-halo`) is a bonus of about .1 to .4 and is not counted in any proof.
- Calendar heat is **not** a background tint: even a 10% tint pulls `vao` text on the darkest art pixels below 4.65:1, so heat is a bar (see Richness).

## Sheet gesture and scroll lock

Bottom sheets (`Sheet`, `ConfirmCard`) close by dragging the handle or title down, or the body when it is scrolled to the top; `useSheetDrag` owns this. A drag past a quarter of the sheet's height, or a fast flick down, closes it; a shorter one springs back. While a save is pending the sheet springs back and never closes.
The sheet follows the finger with `transform` only, and the dim fades with it through `--sheet-drag` on the backdrop's opacity, so no layout or new translucent surface is involved. Reduced motion drops the transitions but keeps the gesture.
While a sheet is open the page behind is pinned (`html.sheet-open`, body fixed at its scroll offset) and the sheet has `overscroll-behavior: contain`, so a drag never scrolls or bounces the page; the offset is restored on close.

## Type

- One family: **Be Vietnam Pro** (designed for Vietnamese diacritics) via `next/font/google`, weights 400/500/600/700, subsets `latin`, `vietnamese`.
- All money uses `font-variant-numeric: tabular-nums` (`tabular-nums` class) so columns align.
- Scale (px): 13 caption, 15 body, 17 row title, 20 section title, 28 screen title, 40 hero amount (700, letter-spacing −0.02em).
- Sentence case everywhere. No ALL-CAPS labels, no eyebrow labels, no middle-dot meta strings, no arrows appended to buttons.

## Layout

```
┌───────────── 390 ─────────────┐
│ Tháng 12                      │  ← header text straight on the open sky
│ −6.600.000đ                   │     hero amount (40px), caption on a hero-chip
│ [▓▓▓▓▓▓▓▓░░ 83% ngân sách   ] │  ← glass-list card
├───────────────────────────────┤
│ ┌ Hôm nay ───────────────────┐│  ← glass-list panel, 24px radius
│ │ [icon] Trà sữa    −35.000đ ││  ← row: 56px min height, hairline divider
│ │ [icon] Đổ xăng    −50.000đ ││
│ └────────────────────────────┘│
│ ( gõ: "trà sữa 35k"…   [📷] ) │  ← entry bar, glass-strong pill above the nav
│ ( Trang chính  Lịch  …  Cài đặt )│  ← nav pill, glass-strong, lucide icons + labels
└───────────────────────────────┘
```

- Left-aligned text; amounts right-aligned in rows. The scene shows between panels, so keep gaps of 16px; do not stack panels edge to edge.
- Radii by hierarchy: panels and sheets 24px (`rounded-panel`), cards 20px, inputs and buttons 14px (`rounded-control`), entry bar and nav pill fully rounded, chips 999px.
- Shadows are part of the glass tokens (`--glass-shadow`); nothing else floats.
- Touch targets ≥ 44×44px; nav items ≥ 48px tall; safe-area padding at the bottom (`env(safe-area-inset-bottom)`). The app layout reserves 5.5rem under every screen for the nav pill; Trang chính adds its own spacer for the entry bar above it.
- The confirm card and the other sheets are **bottom sheets** sliding up (the one motion moment, 220ms ease-out; respect `prefers-reduced-motion`).
- Screens: each ends in glass panels only. Lịch: month grid on one panel, selected-day list below. Thống kê: insight line, "Chi theo nhóm" and "6 tháng gần nhất" each on a panel; chart colours come from the theme tokens of the theme on screen (`useTheme()` in `src/lib/theme.ts`), the tooltip is a solid `card`. Sổ nợ: person rows on a panel, totals on a card, the debt detail with its interest breakdown on panels. Cài đặt: every section (Giao diện, Ngân sách, Danh mục, Khoản cố định, Dữ liệu) is one panel with its title inside. Error, 404 and offline: one panel on the flat sky colour; `public/offline.html` is self-contained (inline CSS, `prefers-color-scheme`).

## Icons

`lucide-react` everywhere (no emoji in UI chrome). Category icons map from `system_key`: an_uong→Utensils, di_lai→Fuel, mua_sam→ShoppingCart, nha_o→Home, dien_nuoc→Lightbulb, gia_dinh→Users, giai_tri→Gamepad2, suc_khoe→Pill, hoc_tap→BookOpen, lai_di_vay→Percent, khac_chi→Package, luong→Wallet, lai_tiet_kiem→PiggyBank, lai_cho_muon→HandCoins, thuong→Gift, khac_thu→Plus. Custom categories without a key: first letter in a `tim-soft` circle.

Nav: Trang chính→House, Lịch→CalendarDays, Thống kê→ChartPie, Sổ nợ→NotebookPen, Cài đặt→Settings.

## Copy

Plain Vietnamese, the user's words: "Lưu", "Huỷ", "Ghi trả nợ", "Đã lưu". Buttons say what happens. Errors say what happened and what to do ("Tuấn chỉ còn nợ 1.540.000đ"). Empty states invite action ("Chưa có khoản nào hôm nay. Gõ thử \"cà phê 25k\" ở ô bên dưới.").

## Quality floor

Visible focus ring (2px `tim-text`, 2px offset), contrast ≥ 4.5:1 for every text and surface pair (≥ 4.65 on glass, proven above), `prefers-reduced-motion` respected, no horizontal scroll at 360px, works at 1024px+ by centering a 480px column.

## Richness (added after research — keeps the screens from feeling flat)

References looked at: paper-ledger apps that let you write lines directly (Yurit Budget, BillNote), text-first entry (Purple Ledger), and fintech concepts that use vivid charts plus gentle contextual nudges.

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
   The table lists the day values; `[data-theme="dark"]` lightens each so icons and bars read on dark glass. Text on tints stays `text`; tint colors are for icons, bars and slices only (check 3:1 for graphical objects).
2. **The "Đã ghi" stamp.** When an entry is saved, the new row shows a small rotated (−6°) outlined stamp "Đã ghi" in `tim-text` for ~900ms that fades out, like a teacher's stamp in a notebook. This is the second and last motion moment (with the bottom sheet). Disabled under `prefers-reduced-motion`.
3. **Line-art empty states.** Each screen's empty state sits on a `.glass-list` panel with a small inline SVG drawn in 1.5px `ink` strokes with one `tim-text` accent (home: open notebook + pen; Lịch: calendar page; Thống kê: three bars; Sổ nợ: two hands passing a note; error: torn page). 96px tall, left-aligned above the empty-state sentence.
4. **Calendar heat.** Under each day's amounts a short `tim-text` bar, 0 / 8 / 16 / 24 / 36px by expense quantile of the month, so heavy days are visible at a glance. The selected day gets a `tim-soft` fill and a 2px `tim-text` outline; today's number sits in a `tim` circle.
5. **One insight line on Thống kê.** A single plain sentence above the charts comparing this month with last ("Tháng này chi ít hơn tháng trước 12%." / "… nhiều hơn …"), computed from `monthlyTotals`. No nudges or popups elsewhere.
6. **Handwritten touch, sparingly.** The confirm sheet shows the parsed original text the user typed in `muted` italic under the fields ("bạn gõ: trà sữa 35k"), so it reads like a note next to the ledger line.

