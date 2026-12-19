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
