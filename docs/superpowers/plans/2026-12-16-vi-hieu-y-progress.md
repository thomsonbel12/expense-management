# SDD ledger — plan: /home/user/vi-hieu-y/docs/superpowers/plans/2026-12-16-vi-hieu-y.md
Spec: docs/superpowers/specs/2026-12-16-vi-hieu-y-design.md
Branch: vi-hieu-y-impl (from main 1f75a62)

## Pre-flight scan
| Pair / task | Produces vs consumes | Finding |
|---|---|---|
| T1→T2,T3,T7,T9 | money/dates utils | consistent |
| T2→T7,T8,T12 | DebtTerms/DebtEvent/splitPayment/snapshot/allocatePayment | consistent |
| T3→T7,T9,T10 | monthSummary/budgetStatus/dueRecurring/dueDate/monthlyTotals | consistent |
| T4→T5..T13 | tables, consume_ai_quota, Database types | consistent |
| T5→T6,T7,T11 | requireUser/demoSessionId/clients | consistent |
| T6→T7,T13 | parser, fake parser | T13 expects CSV contain "Trà sữa" → fake must set note; T6 text silent. Ruling below |
| T7→T8 | planCommit | consistent |
| T11→T12 | buildExport | consistent |
| T1 self | scaffold into non-empty dir (docs/, .superpowers/) | create-next-app may refuse. Ruling below |
| T2..T9,T11,T12 self | tests vs signatures | agree |
| T10 self | no unit tests (logic tested in T3) | acceptable, explicit |
| T13 self | needs local Supabase via Docker | docker present |

Ruling: T1 scaffold in a temp dir and move files into repo root if create-next-app refuses the non-empty dir — spec silent, mechanical — cost if wrong: none.
Ruling: T6 fake parser sets note = input text with the amount phrase removed, trimmed, first letter uppercased ("trà sữa 35k" → "Trà sữa") — needed by T13 — cost if wrong: e2e assertion tweak.
Ruling: default model claude-haiku-5-5 (owner chose cheaper model).

## Progress
Ruling: user said use sonnet/opus freely for hard tasks — implementers sonnet by default, opus for T2 (interest engine), T7 (entry flow), final review.
Task 1: complete (commits 1f75a62..0c368be, review clean)
Deferred minors T1 (for final fix wave): formatVndShort 999_950→"1000k"; formatVnd(-0.4)→"-0đ"; extractAmount prefers bare year over later unit amount ("vé 20/12/2026 35k"→2026) — prefer unit match; NFC-normalize input in parseVndAmount/extractAmount; todayVN via formatToParts; boilerplate layout lang="en"/title (carry to T5: set lang="vi", title "Ví Hiểu Ý", remove boilerplate page/svgs).
Task 2: complete (commits 0c368be..8c16adf, review clean)
Deferred minors T2: dedupe amount/OVERPAY checks (debt.ts:137,220); safe-integer guard in accruedInterest product; tests for principal OVER_WAIVE, waiver-closes, replay with adjustment, 31/1→30/3 leftover; allocatePayment negative owed clamps silently.
Task 3: complete (commits 8c16adf..e6f30fd, review clean)
Deferred minors T3: monthlyTotals O(n*m); dueDate no guard dayOfMonth<1 (DB check covers).
Ruling: user wants a demo after each task — show runnable output (pure tasks) or screenshots at 390px (UI tasks).
Ruling: consume_ai_quota becomes (p_bucket, p_day) security definer with server-fixed limits by bucket (user 100, demo 300, demo-session:* 15); no direct writes to ai_usage — implementer's flagged bypass; spec requires quotas to protect cost — cost if wrong: small. T6 must call the 2-arg form.
Ruling: supabase/config.jsonc instead of config.toml (CLI 3.6).
Ruling: user asked to push to github.com/thomsonbel12/expense-management — remote origin; push main (docs) and branch vi-hieu-y-impl after each task.
Note T4: bucket chosen server-side from profiles.is_demo (T6 must enforce); direct RPC calls can only increment own counters — acceptable.
Task 4: complete (commits e6f30fd..0373d4b, review clean)
Deferred minors T4: cap bucket length/p_day range in consume_ai_quota; receipts bucket file_size_limit + image mime types; storage tests for backups select/update/delete; debt_events check (payment parts sum = amount, >=0); types.ts formatting.
Carry to T12 README: owner account must be created AFTER db push (trigger seeds profile/categories).
Task 5: minor (deferred): middleware redirects drop refreshed cookies; /api/* unauth → 307 not 401; sharp undeclared in make-icons; sw icon cache stale; maskable icon reuse; env non-null assertions; isPublicPath untested.
Ruling: demoSessionId wiring belongs to T6 (consumeQuota calls it from server action) — carry to T6 dispatch.
Task 5: fix round 1/5 (1 addressed, 0 open — AI_FAKE restored; commits 6815dee..1ef1958)
Task 5: complete (commits 0373d4b..1ef1958, review clean)
Ruling: user asked for ui-ux-pro-max skill + frontend-design → installed skill to ~/.claude/skills; wrote docs/design/DESIGN.md (binding for looks). Add Task 5b "design system + restyle login/shell" after T6 review; T7–T11 UI follow DESIGN.md and may consult ui-ux-pro-max.
Task 6: complete (commits 1ef1958..99342af, review clean)
Task 6: minor (deferred): fake AMOUNT_PHRASE lacks word boundary ("2 kg"); /mượn\s+(\S+)/ matches "Tuấn mượn 2tr"; "trả X" unhandled in fake; parse errors propagate (T7 must map to AI_ERROR); missing tests wrong-kind category / image no-override.
Open ⚠️ T6: verify zodOutputFormat(z.number().int()) schema accepted by API with a real key (needs owner's Anthropic key) — check at T13/final; T1 extractAmount override for "thứ 2 ... 35k" add test in final wave.
Task 5b: complete (commits 12c35ed..5d3ace9, review clean)
Task 5b: minor (deferred): --shadow-float self-reference in @theme (fix when T7 uses it); nav label 12px raw size; home hero hardcoded placeholder (T7 replaces).
Ruling: user allowed web research for richer UI → DESIGN.md §Richness (tints, stamp, line-art empty states, calendar heat, insight line). T7 told via message; T8–T11 follow it.
Task 7: complete (commits baf5a22..3450d9b, review clean)
Task 7: minor (deferred): client server-action calls lack try/catch for network failure (EntryBar, RecurringBanner, ConfirmCard) — fix in final wave (important for UX); concurrent payments race (lock debt rows in commit_entry); BACKDATED across all matched debts of a person (allocate only debts with lastDate<=date); interest system categories selectable manually in ConfirmCard; stamp setTimeout cleanup; parseContext loads all debts; date input shows browser-locale format.
Task 8: complete (commits 3450d9b..75a6000, review clean)
Task 8: minor (deferred): back link below hero amount in ScreenHeader (move above title); "Ghi nhận trả nợ" vs "Ghi trả nợ" (accepted — clearer for lent direction); sortEvents helper untested; findDebt loads all debts; no future-date bound on dates; split payment delete only undoes one debt's share.
Ruling: formatVndShort must use Vietnamese comma decimal and up to 2 decimals for tr ("1,54tr", "78,7k"), trim trailing zeros, promote 999.950→"1tr" — carried into T9 (calendar uses it heavily); fixes T1 deferred minor too.
Task 9: review: spec ✅, quality Approved, 1 Important (tautological heatLevel ties test) -> fix loop round 1
Task 9: minor (deferred): ?d= day not validated against lastDayOfMonth (shows "ngày 99/12")
Task 9: minor (deferred): ?m= year 0000-0099 passes regex; Date.UTC maps to 19xx
Task 9: minor (deferred): searchParams typed string, Next may pass string[]
Task 9: ⚠️ dueDate clamping covered by Task 3 tests (recurring.test.ts) — confirmed earlier
Task 9: fix round 1/5 (1 addressed, 0 open — tautological ties test; commits 2c6a04b..495bd0f)
Task 9: re-reviewer note on trailer model name dismissed — trailer follows session attribution reminder (Opus 5.5)
Task 9: complete (commits 75a6000..495bd0f, review clean)
Paused by user after Task 9 (limit). Resume at Task 10: brief at .superpowers/sdd/2026-12-16-vi-hieu-y/task-10-brief.md written, implementer NOT dispatched yet. HEAD 495bd0f.
Live demo (paused): minor (deferred): fake parser puts "tiền trọ 3tr5" in Ăn uống — map trọ/nhà → Nhà ở in fakeParse; date input shows US mm/dd (already listed)
Resumed. Task 10: dispatched sonnet implementer (BASE 080aeff)
Task 10: review spec ✅ quality Approved, no Critical/Important
Task 10: minor (deferred): ?m= year 0000-0099 → Date.UTC 19xx / Postgres 500 on year 0 (thong-ke + lich) — tighten regex to (19|20)\d\d
Task 10: minor (deferred): Còn negative uses ASCII "-" (net, not expense); duplicated Vào/Ra/Còn header with Lịch; tooltip borderRadius hard-coded
Task 10: ⚠️ 360/390 layout — controller viewed t10 screenshots
Task 10: complete (commits 080aeff..15deb62, review clean)
Task 11: dispatched opus implementer (BASE 15deb62)
Ruling: restore via security-invoker RPC restore_bundle in migration 0003 (atomic, user_id forced to auth.uid(), demo refused) — non-atomic client-side delete+insert could wipe data on partial failure — cost if wrong: one extra migration to drop
Ruling: CSV guards formula injection (leading ' on = + - @ text cells) — spreadsheet safety for exported notes — cost: cosmetic apostrophe in rare notes
Ruling: category delete refused if used by transactions OR recurring items — FK would 500 otherwise
Task 11: implementer DONE_WITH_CONCERNS (632bb11): 5 concerns forwarded to opus reviewer; receipt images not in backup → deferred to T12/final
Task 11: review (opus) spec ✅ quality Approved, no Critical/Important
Task 11: ⚠️ demo reset must also restore system category names/icons, delete custom categories, reset budget + recurring items → carried into Task 12 dispatch
Task 11: ⚠️ restore of ~5MB bundle vs authenticated statement_timeout 8s untimed → Task 12 implementer to time once; else final wave
Task 11: minor (deferred): timestamp zod accepts any string → SQL 22007 shown as "thử lại" (use z.iso.datetime or map class 22)
Task 11: minor (deferred): buildExport not a consistent snapshot (6 concurrent reads)
Task 11: minor (deferred): bodySizeLimit 6mb applies to all server actions (consider route handler for restore)
Task 11: minor (deferred): restore orphans receipt files; say receipts not in backup in confirm text
Task 11: minor (deferred): shared Sheet duplicates DebtSheet in DebtActions.tsx; restoreBundle unused userId doc; BudgetForm "Đã lưu" stays while typing
Task 11: complete (commits 15deb62..632bb11, review clean)
Task 12: dispatched opus implementer (BASE 632bb11)
Ruling: demo reset via security-definer reset_demo_user (service_role only, atomic, resets system category names/icons from shared defaults, custom cats, budget, ai_usage) — demo visitors can edit settings since T11 — cost: one migration
Ruling: backup path must filter by user_id explicitly (admin client bypasses RLS) with a cross-user test
Task 12: implementer DONE_WITH_CONCERNS (358c7f4): restore 5.37MB = 1.37s OK; 4 concerns forwarded to opus reviewer
Task 12: review (opus) spec ✅ quality Approved, no Critical/Important; implementer concerns 1-4 accepted by reviewer
Task 12: ⚠️ backups bucket per-user policies — confirmed: 0001_init.sql storage policies use <uid>/ prefix for receipts and backups (T4 reviewed)
Task 12: minor (deferred): no route-level tests for cron routes; README restore step should mention 5MB in-app limit; DAILY_SPEND_CAP float literal
Task 12: complete (commits 632bb11..358c7f4, review clean)
Task 13: dispatched sonnet implementer (BASE 358c7f4)
Ruling: e2e uses a dedicated e2e@vihieuy.local user (wiped each run) + demo reset via cron, never the owner — keeps owner data untouched and runs re-runnable
Ruling: Lịch assertion uses U+2212 "−35k" — DESIGN mandates U+2212 for expenses; brief's ASCII "-35k" refers to that cell
Task 13: review spec ✅ quality Approved, no Critical/Important
Task 13: minor (deferred): demo landing has no positive seed assertion; "−35k" not scoped to today's cell; listUsers first page only; bare catch on .env.local load
Task 13: complete (commits 358c7f4..2936162, review clean)
All 13 tasks complete. Next: final whole-branch review (opus) over 1f75a62..HEAD
Final review (opus, 1f75a62..2936162): Ready after fixes — 0 Critical, 5 Important (client action try/catch + error.tsx; demo password/global signOut; Thống kê 1000-row truncation; receipt photos never viewable; receipts bucket no size/mime limit), 5 Minor
Ruling: implement receipt viewing (Important #4) in the fix wave — spec §5 requires "ảnh được lưu kèm giao dịch để xem lại"; plan gap, spec binding — cost if wrong: small UI addition to remove
Ruling: fix wave also takes cheap minors: restore limit 4MB (Vercel 4.5MB), banner logs on due date, SW cache prune, future-date bound on debt events, receipt orphan on mode switch, ?m= regex (19|20)\d\d, fake parser trọ→Nhà ở, README 5MB/demo-password — all small and user-visible
Final fix wave: 13 commits 2936162..c02d342 (all 13 findings), pushed; concerns: retry duplicate softened only, demo password change within 24h restored on next Dùng thử/nightly, Home/Lịch single-select per month, NETWORK_ERROR duplicates. Scoped re-review dispatched (sonnet).
Final fix wave re-review: 13/13 addressed, no new Critical/Important. Final review clean.
