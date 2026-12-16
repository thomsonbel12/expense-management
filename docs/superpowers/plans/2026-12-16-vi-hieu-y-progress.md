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
