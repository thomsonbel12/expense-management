import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

/** Clean slate for the e2e user: no entries, wallets, notes or budgets. */
async function wipe() {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  for (const t of ["savings_moves", "wallets", "transactions", "debt_events", "debts", "month_notes"] as const) await sb.from(t).delete().eq("user_id", uid);
  await sb.from("categories").update({ monthly_budget: null }).eq("user_id", uid);
}

test.beforeEach(wipe);
test.afterEach(wipe);

async function login(page: Page) {
  await page.addInitScript(() => localStorage.setItem("vhy-theme", "light"));
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
}

test("a category budget shows on Thống kê and warns on Trang chính; the AI month note is kept", async ({ page }) => {
  await login(page);

  await page.goto("/cai-dat");
  await page.getByRole("button", { name: "Sửa Ăn uống" }).click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("Ngân sách/tháng").fill("30000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("ngân sách 30k/tháng")).toBeVisible();

  await page.goto("/");
  await page.getByLabel("Ghi một khoản").fill("cà phê 25k");
  await page.getByRole("button", { name: "Gửi" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Ngân sách tháng" })).toContainText("Ăn uống25k / 30k");
  // 25k of 30k is past 80%: the "Đã ghi" line says so
  await expect(page.getByText("Ăn uống: đã dùng 83% ngân sách tháng")).toBeVisible();
  await page.getByLabel("Ghi một khoản").fill("tiền trọ 40k");
  await page.getByRole("button", { name: "Gửi" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Ngoài ngân sách" })).toContainText("Nhà ở40k");

  await page.goto("/thong-ke");
  const budgets = page.getByRole("region", { name: "Ngân sách theo nhóm" });
  await expect(budgets).toContainText("25k / 30k");
  await expect(budgets.getByRole("group", { name: "Ngoài ngân sách" })).toContainText("Nhà ở40k");

  await page.getByRole("button", { name: "Viết nhận xét" }).click();
  await expect(page.getByTestId("month-note")).toContainText("Ăn uống vẫn là nhóm lớn nhất");
  await page.reload();
  await expect(page.getByTestId("month-note")).toContainText("Ăn uống vẫn là nhóm lớn nhất");
  await expect(page.getByRole("button", { name: "Viết lại" })).toBeVisible();
});

test("a savings wallet with a goal shows its progress on Ví", async ({ page }) => {
  await login(page);
  await page.goto("/vi");
  await page.getByRole("button", { name: "Tạo ví" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số dư tài khoản lúc này").fill("1000000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet.getByRole("heading", { name: "Thêm ví tiết kiệm" })).toBeVisible();
  await sheet.getByLabel("Tên ví").fill("Mua xe");
  await sheet.getByLabel("Số dư lúc tạo ví").fill("12000000");
  await sheet.getByLabel("Mục tiêu (tuỳ chọn)").fill("30000000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const goal = page.locator('[data-testid^="goal-"]');
  await expect(goal).toContainText("Mục tiêu 30tr");
  await expect(goal).toContainText("40%");
  await expect(goal).toContainText("Còn thiếu 18tr");

  await page.goto("/");
  const home = page.getByRole("region", { name: "Mục tiêu tiết kiệm" });
  await expect(home).toContainText("Mua xe40%");
  await expect(home).toContainText("Còn thiếu 18tr");
});

test("three or more budgets fold to one total line on Trang chính and open on tap", async ({ page }) => {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  for (const [key, budget] of [["an_uong", 30000], ["di_lai", 100000], ["nha_o", 200000]] as const) {
    await sb.from("categories").update({ monthly_budget: budget }).eq("user_id", uid).eq("system_key", key);
  }
  await login(page);
  await page.getByLabel("Ghi một khoản").fill("cà phê 40k");
  await page.getByRole("button", { name: "Gửi" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const region = page.getByRole("region", { name: "Ngân sách tháng" });
  await expect(region.getByText("Tổng", { exact: true })).toBeVisible();
  await expect(region.getByText("40k / 330k")).toBeVisible();
  await expect(region.getByText("Vượt: Ăn uống")).toBeVisible();
  await expect(region.getByText("Đi lại", { exact: true })).toBeHidden();

  await region.getByText("3 nhóm").click();
  await expect(region.getByText("Đi lại", { exact: true })).toBeVisible();
  await expect(region.getByText("Tổng", { exact: true })).toBeHidden();

  // the month's budget is now the sum of the three
  await page.goto("/cai-dat");
  await expect(page.locator("#ngan-sach")).toContainText("330.000đ mỗi tháng");
});

test("a new category keeps the icon and colour picked for it", async ({ page }) => {
  await login(page);
  await page.goto("/cai-dat");
  await page.getByRole("button", { name: "Thêm danh mục chi" }).click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("Tên danh mục").fill("Thú cưng");
  await sheet.getByRole("button", { name: "PawPrint" }).click();
  await sheet.getByRole("button", { name: "Xanh ngọc" }).click();
  await sheet.getByRole("button", { name: "Thêm", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: "Sửa Thú cưng" }).click();
  sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "PawPrint" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Xanh ngọc" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá danh mục này" }).or(sheet.getByRole("button", { name: "Xoá danh mục" })).click();
  await sheet.getByRole("button", { name: "Bấm lần nữa để xoá danh mục này" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
