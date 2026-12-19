import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function wipe() {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  for (const t of ["transactions", "ingest_tokens", "ai_usage"] as const) await sb.from(t).delete().eq("user_id", uid);
  await sb.from("profiles").update({ ingest_skip_words: ["momo", "tiet kiem", "tat toan", "tien gui"] }).eq("user_id", uid);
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

test("a bank notification sent by the Shortcut is recorded once; ads and wrong tokens are not", async ({ page, playwright }) => {
  await login(page);
  await page.goto("/cai-dat");
  const section = page.getByRole("region", { name: "Tự ghi từ ngân hàng" });
  await section.getByRole("button", { name: "Bật và tạo mã" }).click();
  const auth = (await section.locator("code").nth(1).textContent())!;
  expect(auth).toMatch(/^Bearer \S{20,}$/);

  // a fresh context: the Shortcut has no session cookie
  const api = await playwright.request.newContext({ baseURL: page.url().replace(/\/cai-dat.*$/, "") });
  const send = (text: string, authorization = auth) => api.post("/api/ingest/bank", { headers: { authorization }, data: { text } });
  const notice = "TK 07xxx567|GD: -43.000VND 19/12/26 12:00|SD: 3.400.000VND|ND: com trua";

  let res = await send(notice);
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ saved: true, message: expect.stringContaining("−43.000đ") });

  res = await send(notice);
  expect(await res.json()).toMatchObject({ saved: false, reason: "duplicate" });

  res = await send("GD: -500,000VND 19/12/26|ND: NAP TIEN VI MoMo 0909xxx");
  expect(await res.json()).toMatchObject({ saved: false, reason: "internal", message: expect.stringContaining("momo") });

  // the user's own name, added in Cài đặt, marks a transfer to their other account
  await section.getByLabel("Chuyển nội bộ: bỏ qua khi nội dung có").fill("momo, tiết kiệm, NGUYEN VAN A");
  await section.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(section.getByRole("button", { name: "Đã lưu" })).toBeVisible();
  res = await send("GD: -2,000,000VND|ND: Nguyễn Văn A chuyen sang TCB");
  expect(await res.json()).toMatchObject({ saved: false, reason: "internal" });

  res = await send("Ma OTP cua Quy khach la 123456 cho giao dich 50,000 VND.");
  expect(await res.json()).toMatchObject({ saved: false, reason: "not_transaction" });

  res = await send(notice, "Bearer not-the-right-token-at-all");
  expect(res.status()).toBe(401);

  await page.goto("/");
  await expect(page.getByText("com trua")).toBeVisible();
  await expect(page.getByText("−43.000đ").first()).toBeVisible();

  // a new token cuts the old Shortcut off
  await page.goto("/cai-dat");
  await page.getByRole("region", { name: "Tự ghi từ ngân hàng" }).getByRole("button", { name: "Tạo mã mới" }).click();
  await expect(page.getByRole("region", { name: "Tự ghi từ ngân hàng" }).locator("code").nth(1)).not.toHaveText(auth);
  res = await send("TK 1 -10.000VND ND: x");
  expect(res.status()).toBe(401);
  await api.dispose();
});

test("a short amount offers thousands, and 000 multiplies", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Nhập tay" }).click();
  const sheet = page.getByRole("dialog");
  const amount = sheet.getByRole("textbox", { name: "Số tiền" });
  await amount.fill("45");
  await sheet.getByRole("group", { name: "Gợi ý" }).getByRole("button", { name: "45.000", exact: true }).click();
  await expect(amount).toHaveValue("45.000");
  await sheet.getByRole("button", { name: "Thêm ba số 0" }).click();
  await expect(amount).toHaveValue("45.000.000");
});
