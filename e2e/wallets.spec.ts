import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const SHOTS = process.env.E2E_SHOTS === "1";
const SHOT_DIR = ".superpowers/savings-wallets";

test.use({ deviceScaleFactor: 2 });

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function e2eUserId() {
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  return data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
}

/** Clean slate for the e2e user: no wallets, no moves, no transactions. */
async function wipe() {
  const sb = admin();
  const uid = await e2eUserId();
  for (const t of ["savings_moves", "wallets", "transactions", "debt_events", "debts"] as const) await sb.from(t).delete().eq("user_id", uid);
}

test.beforeEach(wipe);
test.afterEach(wipe);

/** Screenshot in light and dark (same page, theme attribute flipped), when E2E_SHOTS=1. */
async function shot(page: Page, name: string, opts: { full?: boolean; suffix?: string } = {}) {
  if (!SHOTS) return;
  await page.waitForTimeout(450); // sheet slide, count-up
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.screenshot({ path: `${SHOT_DIR}/${name}${opts.suffix ?? ""}-${theme}.png`, fullPage: opts.full ?? false });
  }
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
}

async function login(page: Page) {
  await page.addInitScript(() => localStorage.setItem("vhy-theme", "light"));
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
}

async function save(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
}

const balance = (page: Page, kind: "account" | "savings") => page.getByTestId(`balance-${kind}`).first();

async function move(page: Page, button: string, amount: string, note: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số tiền").fill(amount);
  await sheet.getByLabel("Ghi chú").fill(note);
  return sheet;
}

test("create wallets, deposit, withdraw, the monthly table follows, overdraw is refused", async ({ page }) => {
  await login(page);

  // Trang chính: no wallet yet, an invitation row under the hero
  const row = page.getByTestId("wallet-row");
  await expect(row).toContainText("Thêm ví tiết kiệm");
  await shot(page, "01-home-row-empty");

  // a normal entry first: the account balance must follow it
  await page.getByLabel("Ghi một khoản").fill("cà phê 25k");
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeVisible();
  await save(page);
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();

  await row.click();
  await expect(page).toHaveURL(/\/vi$/);
  await expect(page.getByRole("heading", { name: "Chưa có ví nào" })).toBeVisible();
  await shot(page, "02-vi-empty");

  // first run: the account first
  await page.getByRole("button", { name: "Tạo ví" }).click();
  let sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Tạo ví: tài khoản" })).toBeVisible();
  await sheet.getByLabel("Số dư tài khoản lúc này").fill("12400000");
  await expect(sheet.getByLabel("Số dư tài khoản lúc này")).toHaveValue("12.400.000");
  await shot(page, "03-create-account");
  await save(page);

  // then a savings wallet, which can be skipped
  await expect(sheet.getByRole("heading", { name: "Thêm ví tiết kiệm" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Để sau" })).toBeVisible();
  await sheet.getByLabel("Tên ví").fill("Tiết kiệm");
  await sheet.getByLabel("Số dư lúc tạo ví").fill("30000000");
  await shot(page, "04-create-savings");
  await save(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // opening balances; the 25k coffee spent today is counted (the account starts today)
  await expect(balance(page, "savings")).toHaveText("30.000.000đ");
  await expect(balance(page, "account")).toHaveText("12.375.000đ");
  await expect(page.getByText("Mua bằng thẻ trừ vào Tài khoản khi bạn trả thẻ; khoản nợ chỉ tính khi bật Tiền đi qua tài khoản.")).toBeVisible();
  await shot(page, "05-vi-balances", { full: true });

  // deposit 5tr: account −5tr, savings +5tr
  sheet = await move(page, "Gửi vào tiết kiệm", "5tr", "Dư tháng này");
  await expect(sheet.getByText("Ví đang có 30.000.000đ")).toBeVisible();
  await shot(page, "06-deposit-sheet");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("35.000.000đ");
  await expect(balance(page, "account")).toHaveText("7.375.000đ");

  // withdraw ("rút ruột công trình") 3tr: savings −3tr, account +3tr
  sheet = await move(page, "Rút từ tiết kiệm", "3tr", "Rút ruột công trình");
  await shot(page, "07-withdraw-sheet");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("32.000.000đ");
  await expect(balance(page, "account")).toHaveText("10.375.000đ");

  // the month table: this month deposited 5tr, withdrew 3tr, net +2tr; the year says the same
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const thisMonth = page.getByTestId(`row-${month}`);
  await expect(thisMonth.locator("td").nth(0)).toHaveText("5tr");
  await expect(thisMonth.locator("td").nth(1)).toHaveText("3tr");
  await expect(thisMonth.locator("td").nth(2)).toHaveText("+2tr");
  const totals = page.getByTestId("year-totals");
  await expect(totals.locator("td").nth(0)).toHaveText("5tr");
  await expect(totals.locator("td").nth(1)).toHaveText("3tr");
  await expect(totals.locator("td").nth(2)).toHaveText("+2tr");
  await expect(page.getByText("Rút từ Tiết kiệm").first()).toBeVisible();
  await shot(page, "08-vi-with-table", { full: true });

  // withdrawing more than the wallet holds is refused, nothing changes
  sheet = await move(page, "Rút từ tiết kiệm", "40tr", "");
  await save(page);
  await expect(sheet.getByRole("alert")).toHaveText("Chỉ rút được tối đa 32.000.000đ từ ví này vào ngày " + new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }));
  await shot(page, "09-overdraw-error");
  await sheet.getByRole("button", { name: "Huỷ" }).click();
  await expect(balance(page, "savings")).toHaveText("32.000.000đ");

  // Trang chính: the row, and the month figures are the ones from before (savings moves are not income or expense)
  await page.goto("/");
  await expect(page.getByTestId("wallet-row")).toContainText("10.375.000đ");
  await expect(page.getByTestId("wallet-row")).toContainText("32.000.000đ");
  // the eye hides both figures, and the choice survives a reload (cookie read on the server)
  await page.getByRole("button", { name: "Ẩn số dư" }).click();
  await expect(page.getByTestId("wallet-row")).not.toContainText("10.375.000đ");
  await page.reload();
  await expect(page.getByTestId("wallet-row")).not.toContainText("32.000.000đ");
  await page.getByRole("button", { name: "Hiện số dư" }).click();
  await expect(page.getByTestId("wallet-row")).toContainText("32.000.000đ");
  const hero = page.locator("section[aria-labelledby=hero-label]");
  await expect(hero).toContainText("−25k");
  await expect(hero.locator("dl > div").nth(0)).toContainText("0đ");
  await expect(hero).toContainText("−25.000đ");
  await shot(page, "10-home-row");

  // year switcher: last year is empty
  await page.goto("/vi");
  await page.getByRole("link", { name: "Năm trước" }).click();
  await expect(page).toHaveURL(/y=\d{4}/);
  await expect(page.getByTestId("year-totals").locator("td").nth(2)).toHaveText("—0đ");

  // Cài đặt opens Ví
  await page.goto("/cai-dat");
  await page.getByRole("link", { name: "Mở Ví" }).click();
  await expect(page).toHaveURL(/\/vi$/);
});

test("edit and delete a move, rename a wallet, a wallet with moves cannot be deleted", async ({ page }) => {
  await login(page);
  await page.goto("/vi");
  await page.getByRole("button", { name: "Tạo ví" }).click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số dư tài khoản lúc này").fill("1000000");
  await save(page);
  await sheet.getByLabel("Tên ví").fill("Mua xe");
  await sheet.getByLabel("Số dư lúc tạo ví").fill("0");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("0đ");

  // nothing to withdraw yet
  sheet = await move(page, "Rút từ tiết kiệm", "1k", "");
  await save(page);
  await expect(sheet.getByRole("alert")).toContainText("Ví này chưa có tiền để rút");
  await sheet.getByRole("button", { name: "Huỷ" }).click();

  // deposit 2tr then withdraw 1tr
  await move(page, "Gửi vào tiết kiệm", "2tr", "Lương");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("2.000.000đ");
  await move(page, "Rút từ tiết kiệm", "1tr", "");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("1.000.000đ");

  // editing the withdrawal to 2tr is fine (the wallet empties), 3tr is refused
  await page.getByRole("button", { name: /Sửa khoản rút từ Mua xe/ }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số tiền").fill("3tr");
  await save(page);
  await expect(sheet.getByRole("alert")).toContainText("Chỉ rút được tối đa 2.000.000đ");
  await sheet.getByLabel("Số tiền").fill("2tr");
  await save(page);
  await expect(balance(page, "savings")).toHaveText("0đ");

  // deleting the deposit now would leave the withdrawal uncovered
  await page.getByRole("button", { name: /Sửa khoản gửi vào Mua xe/ }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá khoản này" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá khoản này" }).click();
  await expect(sheet.getByRole("alert")).toContainText("ví tiết kiệm sẽ âm 2.000.000đ");
  await sheet.getByRole("button", { name: "Huỷ" }).click();

  // delete the withdrawal, then the deposit
  await page.getByRole("button", { name: /Sửa khoản rút từ Mua xe/ }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá khoản này" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá khoản này" }).click();
  await expect(balance(page, "savings")).toHaveText("2.000.000đ");

  // a wallet that has moves cannot be deleted
  await page.getByRole("button", { name: "Sửa Mua xe" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("Tên ví").fill("Mua xe máy");
  await sheet.getByRole("button", { name: "Xoá ví" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá ví này" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Ví này đã có khoản gửi hoặc rút nên chưa xoá được");
  await save(page);
  await expect(page.getByRole("heading", { name: "Mua xe máy" })).toBeVisible();

  // an empty wallet can be deleted
  await page.getByRole("button", { name: /Sửa khoản gửi vào Mua xe máy/ }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá khoản này" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá khoản này" }).click();
  await expect(balance(page, "savings")).toHaveText("0đ");
  await page.getByRole("button", { name: "Sửa Mua xe máy" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá ví" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá ví này" }).click();
  await expect(page.getByRole("heading", { name: "Mua xe máy" })).toHaveCount(0);
});

test("the export carries wallets and moves", async ({ page }) => {
  const uid = await e2eUserId();
  const sb = admin();
  const { data: w } = await sb.from("wallets").insert({ user_id: uid, kind: "savings", name: "Xuất thử", opening_balance: 100, opened_on: "2026-01-01" }).select("id").single();
  await sb.from("savings_moves").insert({ user_id: uid, wallet_id: w!.id, direction: "deposit", amount: 50, occurred_on: "2026-01-02" });
  await login(page);
  const res = await page.request.get("/api/export?format=json");
  expect(res.ok()).toBe(true);
  const bundle = await res.json();
  expect(bundle.version).toBe(1);
  expect(bundle.wallets.map((x: { name: string }) => x.name)).toEqual(["Xuất thử"]);
  expect(bundle.savingsMoves).toHaveLength(1);
});

test("a wallet made in another tab shows up without reloading", async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL!;
  const ctx = await browser.newContext({ baseURL, locale: "vi-VN", viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  try {
    await login(page);
    await page.goto("/vi");
    await expect(page.getByRole("heading", { name: "Chưa có ví nào" })).toBeVisible();
    await page.waitForTimeout(1500); // let the realtime channel subscribe
    await admin().from("wallets").insert({ user_id: await e2eUserId(), kind: "account", name: "Tài khoản", opening_balance: 777000, opened_on: "2026-01-01" });
    await expect(balance(page, "account")).toHaveText("777.000đ", { timeout: 8_000 });
  } finally {
    await ctx.close();
  }
});

test("demo: wallets work and the daily reset clears them", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/vi");
  await page.getByRole("button", { name: "Tạo ví" }).click();
  await page.getByRole("dialog").getByLabel("Số dư tài khoản lúc này").fill("500000");
  await save(page);
  await page.getByRole("dialog").getByRole("button", { name: "Để sau" }).click();
  await expect(balance(page, "account")).toBeVisible();

  const reset = await page.request.get("/api/cron/reset-demo", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(reset.ok()).toBe(true);
  // the reset also puts the demo password back, which ends the visitor's session
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/vi");
  await expect(page.getByRole("heading", { name: "Chưa có ví nào" })).toBeVisible();
});

test("360px: Ví has no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const uid = await e2eUserId();
  const sb = admin();
  await sb.from("wallets").insert({ user_id: uid, kind: "account", name: "Tài khoản", opening_balance: -1250000, opened_on: "2026-01-01" });
  const { data: a } = await sb.from("wallets").insert({ user_id: uid, kind: "savings", name: "Tiết kiệm dài hạn", opening_balance: 120000000, opened_on: "2026-01-01" }).select("id").single();
  await sb.from("wallets").insert({ user_id: uid, kind: "savings", name: "Mua xe", opening_balance: 0, opened_on: "2026-01-01" });
  const year = new Date().getFullYear();
  await sb.from("savings_moves").insert([
    { user_id: uid, wallet_id: a!.id, direction: "deposit", amount: 12500000, occurred_on: `${year}-01-05`, note: "Lương tháng 1" },
    { user_id: uid, wallet_id: a!.id, direction: "withdraw", amount: 45000000, occurred_on: `${year}-02-10`, note: "Rút ruột công trình" },
    { user_id: uid, wallet_id: a!.id, direction: "deposit", amount: 3000000, occurred_on: `${year}-02-20`, note: "" },
  ]);
  await login(page);
  await page.goto("/vi");
  await expect(balance(page, "savings")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  await shot(page, "11-vi-360", { full: true });
  await page.goto("/");
  await shot(page, "12-home-360");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  await page.goto("/vi");
  await page.getByRole("button", { name: "Rút từ tiết kiệm", exact: true }).click();
  await shot(page, "13-withdraw-sheet-360");
});

test("savings interest: Cập nhật số dư records the gap inside the wallet, a rate accrues daily, neither touches the account", async ({ page }) => {
  const sb = admin();
  const uid = await e2eUserId();
  const ago = new Date(Date.now() + 7 * 3600_000 - 10 * 86_400_000).toISOString().slice(0, 10); // 10 days ago, VN time
  await sb.from("wallets").insert([
    { user_id: uid, kind: "account", name: "Tài khoản", opening_balance: 1_000_000, opened_on: ago },
    { user_id: uid, kind: "savings", name: "Túi Thần Tài", opening_balance: 25_000_000, opened_on: ago, rate_bp: 400, accrued_on: ago },
  ]);
  await login(page);
  await page.goto("/vi");

  // 10 days at 4%/năm on 25tr ≈ 27.411đ, added once as a running interest row
  const pocket = page.getByRole("region", { name: "Túi Thần Tài" });
  await expect(pocket.getByTestId("balance-savings")).toContainText("25.027.411");
  await expect(pocket).toContainText("Lãi 4%/năm");
  await expect(page.getByRole("button", { name: /Sửa khoản lãi Túi Thần Tài/ })).toBeVisible();
  await expect(balance(page, "account")).toContainText("1.000.000");

  // reopening the page does not add it again
  await page.reload();
  await expect(pocket.getByTestId("balance-savings")).toContainText("25.027.411");

  // the real balance is a bit higher: the gap is interest
  await pocket.getByRole("button", { name: "Cập nhật số dư" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("textbox").fill("25.030.000");
  await expect(sheet.getByTestId("balance-gap")).toHaveText("Lãi +2.589đ");
  await save(page);
  await expect(sheet).toBeHidden();
  await expect(pocket.getByTestId("balance-savings")).toContainText("25.030.000");
  await expect(balance(page, "account")).toContainText("1.000.000");

  // lower than the app thought: an adjustment
  await pocket.getByRole("button", { name: "Cập nhật số dư" }).click();
  await sheet.getByRole("textbox").fill("25.000.000");
  await expect(sheet.getByTestId("balance-gap")).toHaveText("Điều chỉnh −30.000đ");
  await save(page);
  await expect(pocket.getByTestId("balance-savings")).toContainText("25.000.000");

  // an interest row can only be deleted
  await page.getByRole("button", { name: /Sửa khoản điều chỉnh Túi Thần Tài/ }).click();
  await expect(sheet.getByRole("heading", { name: "Điều chỉnh số dư" })).toBeVisible();
  await sheet.getByRole("button", { name: "Xoá khoản này" }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá khoản này" }).click();
  await expect(pocket.getByTestId("balance-savings")).toContainText("25.030.000");

  // change the rate from the wallet sheet
  await page.getByRole("button", { name: "Sửa Túi Thần Tài" }).click();
  await sheet.getByLabel("Lãi suất %/năm (tuỳ chọn)").fill("3,5");
  await save(page);
  await expect(pocket).toContainText("Lãi 3,5%/năm");

  // income on the home screen is untouched
  await page.goto("/");
  await expect(page.getByText("+2.589")).toHaveCount(0);
});

test("gửi and rút show in the history of Trang chính and Lịch", async ({ page }) => {
  const sb = admin();
  const uid = await e2eUserId();
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const { data } = await sb
    .from("wallets")
    .insert({ user_id: uid, kind: "savings", name: "Công trình", opening_balance: 1_000_000, opened_on: `${today.slice(0, 8)}01` })
    .select("id")
    .single();
  await sb.from("savings_moves").insert([
    { user_id: uid, wallet_id: data!.id, direction: "deposit", amount: 300_000, occurred_on: today, note: "" },
    { user_id: uid, wallet_id: data!.id, direction: "withdraw", amount: 120_000, occurred_on: today, note: "Rút ruột" },
  ]);
  await login(page);
  const deposit = page.getByRole("link", { name: /Gửi vào Công trình/ });
  await expect(deposit).toBeVisible();
  await expect(deposit).toContainText("Tiết kiệm, không tính vào thu chi");
  await expect(page.getByRole("link", { name: /Rút từ Công trình/ })).toContainText("Rút ruột, không tính vào thu chi");

  await page.goto("/lich");
  await expect(page.getByRole("link", { name: /Gửi vào Công trình/ })).toBeVisible();
  await page.getByRole("link", { name: /Rút từ Công trình/ }).click();
  await expect(page).toHaveURL(/\/vi$/);
});
