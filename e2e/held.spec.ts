import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function wipe() {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  for (const t of ["debt_events", "debts", "transactions"] as const) await sb.from(t).delete().eq("user_id", uid);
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

test("giữ hộ: someone's money you keep sits in its own tab, not in Mình nợ họ, and is paid back with Trả nợ", async ({ page }) => {
  await login(page);
  await page.getByLabel("Ghi một khoản").fill("giữ hộ Nam 500k");
  await page.getByRole("button", { name: "Gửi" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("radio", { name: "Giữ hộ" })).toBeChecked();
  await expect(sheet.getByLabel("Lãi %/tháng")).toHaveCount(0);
  await sheet.getByPlaceholder("Tên người").fill("Nam");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet).toBeHidden();

  await page.goto("/so-no");
  await expect(page.getByText("Đang giữ hộ 500k")).toBeVisible();
  await page.getByRole("tab", { name: /Giữ hộ/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Nam");
  await page.getByRole("tab", { name: /Đi mượn/ }).click();
  await expect(page.getByRole("tabpanel")).not.toContainText("Nam");

  // paying it back: Trả nợ picks Nam from the people you owe
  await page.goto("/");
  await page.getByLabel("Ghi một khoản").fill("trả Nam 500k");
  await page.getByRole("button", { name: "Gửi" }).click();
  await sheet.getByText("Trả nợ", { exact: true }).click();
  await sheet.getByRole("combobox", { name: "Người" }).selectOption("Nam");
  await sheet.getByRole("textbox", { name: "Số tiền" }).fill("500.000");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet).toBeHidden();
  await page.goto("/so-no");
  await expect(page.getByText("Đang giữ hộ")).toHaveCount(0);
});

test("hạn trả: set when lending, shown in Sổ nợ and on the debt, changed from Sửa khoản này", async ({ page }) => {
  await login(page);
  await page.getByLabel("Ghi một khoản").fill("cho Lan mượn 1tr");
  await page.getByRole("button", { name: "Gửi" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByPlaceholder("Tên người").fill("Lan");
  await expect(async () => {
    await sheet.getByLabel("Hạn trả (tuỳ chọn)").fill("2099-01-20");
    await expect(sheet.getByLabel("Hạn trả (tuỳ chọn)")).toHaveValue("2099-01-20");
  }).toPass();
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet).toBeHidden();

  await page.goto("/so-no");
  await expect(page.getByRole("tabpanel")).toContainText("hạn 20/01");
  await page.getByRole("link", { name: /Lan/ }).click();
  await expect(page.getByText("Hạn trả 20/01/2099.")).toBeVisible();

  await page.getByRole("button", { name: "Sửa khoản này" }).click();
  await expect(async () => {
    await sheet.getByLabel("Hạn trả (tuỳ chọn)").fill("");
    await sheet.getByLabel("Hạn trả (tuỳ chọn)").fill("2099-02-10");
    await expect(sheet.getByLabel("Hạn trả (tuỳ chọn)")).toHaveValue("2099-02-10");
  }).toPass();
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Hạn trả 10/02/2099.")).toBeVisible();
});
