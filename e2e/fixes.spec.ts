import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const SHOT_DIR = ".superpowers/sdd/2026-12-16-vi-hieu-y/shots";
const SHOTS = process.env.E2E_SHOTS === "1";

test.use({ deviceScaleFactor: 2 });

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

async function login(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
}

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

test("a send while offline keeps the text and says so", async ({ page }) => {
  await login(page);
  await page.getByLabel("Ghi một khoản").fill("bánh mì 20k");
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByText("Chưa kết nối được, bạn kiểm tra mạng rồi thử lại nhé")).toBeVisible();
  await expect(page.getByLabel("Ghi một khoản")).toHaveValue("bánh mì 20k");
  await expect(page.getByLabel("Ghi một khoản")).toBeEnabled();
  if (SHOTS) await page.waitForTimeout(400); // let the toast finish fading in
  await shot(page, "fix-network-error");
  await page.context().setOffline(false);
});

test("a receipt photo can be viewed again from the edit card", async ({ page }) => {
  await login(page);
  // a receipt-like JPEG drawn in the page itself
  const jpeg = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 900;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 600, 900);
    g.fillStyle = "#1b2340";
    g.font = "bold 40px sans-serif";
    g.fillText("CỬA HÀNG ABC", 140, 90);
    g.font = "32px sans-serif";
    ["Bánh mì      20.000", "Cà phê       25.000", "------------------", "Tổng         45.000"].forEach((t, i) =>
      g.fillText(t, 80, 220 + i * 70),
    );
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "hoa-don.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(jpeg, "base64"),
  });
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Xem lại rồi lưu")).toBeVisible();
  await sheet.getByLabel("Số tiền").fill("45k");
  await sheet.getByRole("combobox").selectOption({ label: "Ăn uống" });
  await sheet.getByLabel("Ghi chú").fill("Hoá đơn ABC");
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();

  await page.getByRole("button", { name: /Hoá đơn ABC/ }).first().click();
  const link = page.getByRole("dialog").getByRole("link", { name: /Xem hoá đơn/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/receipts\//);
  await expect
    .poll(() => link.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  await shot(page, "fix-receipt-view");

  // leave the day as it was for the smoke test (deleting also removes the photo)
  await page.getByRole("dialog").getByRole("button", { name: "Xoá" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bấm lần nữa để xoá" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Hoá đơn ABC")).toHaveCount(0);
});

test("Dùng thử recovers a changed demo password, and sign-out is per browser", async ({ page, browser }) => {
  const sb = admin();
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const demo = list!.users.find((u) => u.email === process.env.DEMO_EMAIL)!;
  // what a visitor could do with their own session: the stored password no longer matches
  await sb.auth.admin.updateUserById(demo.id, { password: randomBytes(18).toString("base64url") });

  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();

  // a second visitor
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page2 = await other.newPage();
  await page2.goto("/login");
  await page2.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page2.getByLabel("Ghi một khoản")).toBeVisible();

  // the first visitor signs out; the second stays signed in
  await page.goto("/cai-dat");
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page2.goto("/cai-dat");
  await expect(page2.getByText("Bạn đang dùng thử")).toBeVisible();
  await other.close();
});
