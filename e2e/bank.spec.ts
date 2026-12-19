import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function wipe() {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  for (const t of ["transactions", "ingest_tokens", "ai_usage", "bank_pending", "savings_moves", "wallets"] as const) await sb.from(t).delete().eq("user_id", uid);
  await sb.from("profiles").update({ ingest_skip_words: ["momo", "tiet kiem", "tat toan", "tien gui"], ingest_review_all: false }).eq("user_id", uid);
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
  expect(await res.json()).toMatchObject({ saved: false, reason: "pending", message: expect.stringContaining("momo") });

  // the user's own name, added in Cài đặt, marks a transfer to their other account
  await section.getByLabel("Chuyển nội bộ: chờ xác nhận khi nội dung có").fill("momo, tiết kiệm, NGUYEN VAN A");
  await section.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(section.getByRole("button", { name: "Đã lưu" })).toBeVisible();
  res = await send("GD: -2,000,000VND|ND: Nguyễn Văn A chuyen sang TCB");
  expect(await res.json()).toMatchObject({ saved: false, reason: "pending" });

  res = await send("Ma OTP cua Quy khach la 123456 cho giao dich 50,000 VND.");
  expect(await res.json()).toMatchObject({ saved: false, reason: "not_transaction" });

  res = await send(notice, "Bearer not-the-right-token-at-all");
  expect(res.status()).toBe(401);

  await page.goto("/");
  await expect(page.getByText("com trua")).toBeVisible();
  await expect(page.getByText("−43.000đ").first()).toBeVisible();

  // a new token cuts the old Shortcut off
  await page.goto("/cai-dat");
  const region = page.getByRole("region", { name: "Tự ghi từ ngân hàng" });
  // a click before hydration is ignored: press again until the new token shows
  await expect(async () => {
    await region.getByRole("button", { name: "Tạo mã mới" }).click();
    await expect(region.locator("code").nth(1)).toBeVisible({ timeout: 3000 });
  }).toPass();
  await expect(region.locator("code").nth(1)).not.toHaveText(auth);
  res = await send("TK 1 -10.000VND ND: x");
  expect(res.status()).toBe(401);
  await api.dispose();
});

test("Chờ xác nhận: a MoMo notice waits on Trang chính for a category, a savings wallet or Bỏ qua", async ({ page, playwright }) => {
  const sb = admin();
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const uid = data!.users.find((u) => u.email === process.env.E2E_EMAIL)!.id;
  await sb.from("wallets").insert({ user_id: uid, kind: "savings", name: "Túi Thần Tài", opening_balance: 0, opened_on: "2026-01-01" });
  await login(page);
  await page.goto("/cai-dat");
  const section = page.getByRole("region", { name: "Tự ghi từ ngân hàng" });
  await section.getByRole("button", { name: "Bật và tạo mã" }).click();
  const auth = (await section.locator("code").nth(1).textContent())!;
  const api = await playwright.request.newContext({ baseURL: page.url().replace(/\/cai-dat.*$/, "") });
  const send = (text: string) => api.post("/api/ingest/bank", { headers: { authorization: auth }, data: { text } });
  for (const [amount, id] of [["40,000", "A1"], ["500,000", "B2"], ["10,000", "C3"]]) {
    const res = await send(`GD: -${amount}VND|ND: Ecom.EW${id}.MOMO.CashIn`);
    expect(await res.json()).toMatchObject({ saved: false, reason: "pending" });
  }
  await api.dispose();

  // Trang chính only points to it; the list has its own page
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Chờ xác nhận \(3\)/ })).toBeVisible();
  // the bell at the top of the hero goes straight there
  await page.getByRole("link", { name: "Chờ xác nhận: 3 khoản" }).click();
  await expect(page).toHaveURL(/\/cho-xac-nhan$/);
  await expect(page.getByRole("region", { name: /Chờ xác nhận \(3\)/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lãi đi vay" })).toHaveCount(0);
  const box = page.getByRole("region", { name: /Chờ xác nhận/ });
  // all three read "Qua MoMo…": tell them apart by amount
  const item = (amount: string) => box.getByRole("listitem").filter({ hasText: amount });

  // a real payment through MoMo: pick its category
  await item("40.000").getByRole("button", { name: "Ăn uống" }).click();
  await expect(page.getByRole("region", { name: /Chờ xác nhận \(2\)/ })).toBeVisible();


  // a top-up of the savings pocket
  await item("500.000").getByRole("button", { name: "Gửi vào Túi Thần Tài" }).click();
  await expect(page.getByRole("region", { name: /Chờ xác nhận \(1\)/ })).toBeVisible();

  // neither
  await item("10.000").getByRole("button", { name: "Bỏ qua" }).click();
  await expect(page.getByText("Không còn khoản nào chờ.")).toBeVisible();
  await expect(page.getByText("Qua MoMo (nạp ví hoặc thanh toán)")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Chờ xác nhận \(/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Chờ xác nhận", exact: true })).toBeVisible(); // the bell stays, with no count
  await expect(page.getByRole("link", { name: /Gửi vào Túi Thần Tài/ })).toBeVisible();
  expect((await sb.from("transactions").select("amount").eq("user_id", uid)).data).toEqual([{ amount: 40000 }]);
});

test("Luôn chờ xác nhận: with the box ticked, even an ordinary notice waits", async ({ page, playwright }) => {
  await login(page);
  await page.goto("/cai-dat");
  const section = page.getByRole("region", { name: "Tự ghi từ ngân hàng" });
  await section.getByRole("button", { name: "Bật và tạo mã" }).click();
  const auth = (await section.locator("code").nth(1).textContent())!;
  const box = section.getByRole("checkbox", { name: /Luôn chờ xác nhận/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeEnabled(); // disabled while it saves
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("region", { name: "Tự ghi từ ngân hàng" }).getByRole("checkbox", { name: /Luôn chờ xác nhận/ })).toBeChecked();

  const api = await playwright.request.newContext({ baseURL: page.url().replace(/\/cai-dat.*$/, "") });
  const res = await api.post("/api/ingest/bank", { headers: { authorization: auth }, data: { text: "TK 07xxx|GD: -43.000VND|ND: com trua" } });
  expect(await res.json()).toMatchObject({ saved: false, reason: "pending", message: "Chờ bạn xác nhận trong app" });
  await api.dispose();

  await page.goto("/cho-xac-nhan");
  const item = page.getByRole("listitem").filter({ hasText: "com trua" });
  await expect(item).not.toContainText("có chữ");
  await item.getByRole("button", { name: "Ăn uống" }).click();
  await expect(page.getByText("Không còn khoản nào chờ.")).toBeVisible();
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
