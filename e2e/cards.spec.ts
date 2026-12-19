import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test.use({ deviceScaleFactor: 2 });

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function e2eUserId() {
  const { data } = await admin().auth.admin.listUsers({ perPage: 1000 });
  return data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
}

/** Clean slate: purchase debts go with their transactions; cards last (a card with debts cannot go). */
async function wipe() {
  const sb = admin();
  const uid = await e2eUserId();
  for (const t of ["savings_moves", "wallets", "transactions", "debt_events", "debts", "cards"] as const) {
    const { error } = await sb.from(t).delete().eq("user_id", uid);
    if (error) throw new Error(`wipe ${t}: ${error.message}`);
  }
}

test.beforeEach(wipe);
test.afterEach(wipe);

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

async function login(page: Page) {
  await page.addInitScript(() => localStorage.setItem("vhy-theme", "light"));
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
}

async function accountBalance(page: Page) {
  await page.goto("/vi");
  return page.getByTestId("balance-account").first();
}

test("a card: attach an old debt, buy with it, pay it; Tài khoản drops only when a purchase is paid", async ({ page }) => {
  const sb = admin();
  const uid = await e2eUserId();
  await sb.from("wallets").insert({ user_id: uid, kind: "account", name: "Tài khoản", opening_balance: 10_000_000, opened_on: "2026-01-01" });
  // an older pay-later debt, typed before cards existed (other case, extra spaces)
  await sb.from("debts").insert({ user_id: uid, direction: "borrowed", person: "spaylater ", principal: 200_000, rate_bp: 0, start_date: today(), note: "" });

  await login(page);
  await expect(await accountBalance(page)).toHaveText("10.000.000đ");

  // Thêm thẻ, then take over the old debt
  await page.goto("/so-no");
  await page.getByRole("button", { name: "Thêm thẻ tín dụng hoặc ví trả sau" }).click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("Tên thẻ").fill("SPaylater");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet.getByText("Gắn 1 khoản nợ SPaylater đang có vào thẻ này?")).toBeVisible();
  await sheet.getByRole("button", { name: "Gắn vào" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const cardRow = page.getByRole("link", { name: /SPaylater/ });
  await expect(cardRow).toContainText("200.000");
  await page.getByRole("tab", { name: /Đi mượn/ }).click();
  await expect(page.getByRole("tabpanel")).not.toContainText("spaylater");

  // a purchase with the card: Tài khoản does not move
  await page.goto("/");
  await page.getByLabel("Ghi một khoản").fill("giày 950940");
  await page.getByRole("button", { name: "Gửi" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("Trả bằng").selectOption({ label: "SPaylater" });
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("bằng SPaylater").first()).toBeVisible();
  await expect(await accountBalance(page)).toHaveText("10.000.000đ");

  // Sổ nợ: the card owes both; Đi mượn still does not list them
  await page.goto("/so-no");
  await expect(cardRow).toContainText("1.150.940");
  await page.getByRole("tab", { name: /Đi mượn/ }).click();
  await expect(page.getByRole("tabpanel")).not.toContainText(/spaylater/i);

  // Trả thẻ in full: only the purchase (not the attached old debt) comes out of Tài khoản
  await cardRow.click();
  await expect(page.getByRole("heading", { name: "SPaylater" })).toBeVisible();
  await page.getByRole("button", { name: "Trả thẻ" }).click();
  sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Số tiền")).toHaveValue("1.150.940");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Hết nợ")).toBeVisible();
  await expect(await accountBalance(page)).toHaveText("9.049.060đ");

  // the paid purchase is locked
  await page.goto("/");
  await page.getByText("Giày").first().click();
  sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Món này đã trả một phần qua thẻ SPaylater. Xoá lần trả trong thẻ trước.")).toBeVisible();
  await expect(sheet.getByLabel("Số tiền")).toBeDisabled();
  await sheet.getByRole("button", { name: "Huỷ" }).click();

  // undo the Trả thẻ from the card's history: owed and Tài khoản go back
  await page.goto("/so-no");
  await cardRow.click();
  await page.getByRole("button", { name: /^Trả \d/ }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá", exact: true }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Chưa có lần trả nào.")).toBeVisible();
  await expect(await accountBalance(page)).toHaveText("10.000.000đ");
});

test("repayments pick the person from a list, and any entry in the history can be edited or deleted", async ({ page }) => {
  const sb = admin();
  await sb.from("debts").insert({ user_id: await e2eUserId(), direction: "lent", person: "Tuấn", principal: 1_000_000, rate_bp: 0, start_date: today(), note: "" });
  await login(page);

  for (const typed of ["tuan trả 300k", "tuan trả 200k"]) {
    await page.getByLabel("Ghi một khoản").fill(typed);
    await page.getByRole("button", { name: "Gửi" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Người")).toHaveValue("Tuấn");
    await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  await page.goto("/so-no");
  await page.getByRole("link", { name: /Tuấn/ }).click();
  const rows = page.getByRole("button", { name: /^Nhận trả \d/ });
  await expect(rows).toHaveCount(2);

  // the older one (listed last): 300k → 400k; 1tr − 400k − 200k = 400k left
  await rows.last().click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số tiền").fill("400000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("400.000").first()).toBeVisible();
  await expect(rows.last()).toContainText("400.000");

  // paying more than is owed is refused and nothing changes
  await rows.first().click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số tiền").fill("900000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet.getByRole("alert")).toContainText("chỉ còn nợ");
  await sheet.getByRole("button", { name: "Huỷ" }).click();

  // delete the newer one
  await rows.first().click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Xoá", exact: true }).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveCount(1);
});

test("Tiền đi qua tài khoản: lending moves Tài khoản, a repayment in kind does not", async ({ page }) => {
  const sb = admin();
  await sb.from("wallets").insert({ user_id: await e2eUserId(), kind: "account", name: "Tài khoản", opening_balance: 1_000_000, opened_on: "2026-01-01" });
  await login(page);

  const send = async (typed: string, cash: boolean) => {
    await page.goto("/");
    await page.getByLabel("Ghi một khoản").fill(typed);
    await page.getByRole("button", { name: "Gửi" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Tiền đi qua tài khoản")).toBeChecked({ checked: cash });
    await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };

  await send("cho tuan mượn 100k", true);
  await expect(await accountBalance(page)).toHaveText("900.000đ");

  await send("tuan trả bằng đồ 50k", false);
  await expect(await accountBalance(page)).toHaveText("900.000đ");

  await send("tuan trả 20k", true);
  await expect(await accountBalance(page)).toHaveText("920.000đ");

  // the history shows which repayment went through the account; still owed 30k
  await page.goto("/so-no");
  await page.getByRole("link", { name: /tuan/i }).click();
  await expect(page.getByRole("button", { name: /^Nhận trả \d/ }).first()).toContainText("qua tài khoản");
  await expect(page.getByText("30.000").first()).toBeVisible();

  // Trang chính and Lịch list what went through the account (not the repayment in kind), outside the day's spend
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Cho tuan mượn/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /tuan trả/i })).toHaveCount(1);
  await page.goto("/lich");
  await expect(page.getByRole("link", { name: /Cho tuan mượn/i })).toBeVisible();
  await page.getByRole("link", { name: /tuan trả/i }).click();
  await expect(page).toHaveURL(/\/so-no\/[0-9a-f-]{36}$/);
});

test("a card: add an item by hand, edit it from the card page, delete it", async ({ page }) => {
  const sb = admin();
  await sb.from("cards").insert({ user_id: await e2eUserId(), name: "TheTest", due_day: null, late_rate_bp: 0 });
  await login(page);
  await page.goto("/so-no");
  await page.getByRole("link", { name: /TheTest/ }).click();

  await page.getByRole("button", { name: "Thêm món nợ" }).click();
  let sheet = page.getByRole("dialog");
  await expect(async () => {
    await sheet.getByLabel("Số tiền").fill("");
    await sheet.getByLabel("Số tiền").fill("300000");
    await expect(sheet.getByLabel("Số tiền")).toHaveValue("300.000");
  }).toPass();
  await sheet.getByLabel("Ghi chú").fill("Phí cũ");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // tap the item: the debt page has Sửa and Xoá
  await page.getByRole("link", { name: /Phí cũ/ }).click();
  await page.getByRole("button", { name: "Sửa khoản này" }).click();
  sheet = page.getByRole("dialog");
  await expect(async () => {
    await sheet.getByLabel("Số tiền gốc").fill("");
    await sheet.getByLabel("Số tiền gốc").fill("350000");
    await expect(sheet.getByLabel("Số tiền gốc")).toHaveValue("350.000");
  }).toPass();
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("350.000").first()).toBeVisible();

  await page.getByRole("button", { name: "Xoá cả khoản nợ" }).click();
  await page.getByRole("button", { name: "Bấm lần nữa để xoá cả khoản" }).click();
  await expect(page).toHaveURL(/\/so-no$/);
});
