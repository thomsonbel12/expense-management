import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

// leave the e2e user's day as it was: later specs (smoke) count on a clean slate
test.afterEach(async () => {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email === process.env.E2E_EMAIL);
  if (user) await sb.from("transactions").delete().eq("user_id", user.id).in("note", ["Bún bò", "Phở gà", "Xe buýt"]);
});

async function login(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
}

/** Two tabs (separate contexts) of the same e2e user, both on the home page. */
async function twoTabs(browser: Browser, baseURL: string) {
  const ctxA = await browser.newContext({ baseURL, locale: "vi-VN", viewport: { width: 390, height: 844 } });
  const ctxB = await browser.newContext({ baseURL, locale: "vi-VN", viewport: { width: 390, height: 844 } });
  const a = await ctxA.newPage();
  const socketsB: string[] = [];
  const b = await ctxB.newPage();
  b.on("websocket", (ws) => socketsB.push(ws.url()));
  await login(a);
  await login(b);
  return { a, b, socketsB, close: () => Promise.all([ctxA.close(), ctxB.close()]) };
}

async function addEntry(page: Page, text: string) {
  await page.getByLabel("Ghi một khoản").fill(text);
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();
}

test("an entry saved in tab A shows up in tab B without reloading", async ({ browser }) => {
  const tabs = await twoTabs(browser, test.info().project.use.baseURL!);
  try {
    await expect(tabs.b.getByText("Bún bò")).toHaveCount(0);
    await addEntry(tabs.a, "bún bò 55k");
    await expect(tabs.a.getByText("Bún bò").first()).toBeVisible();
    await expect(tabs.b.getByText("Bún bò").first()).toBeVisible({ timeout: 5_000 });
    expect(tabs.socketsB.some((u) => u.includes("/realtime/v1/websocket"))).toBe(true);
  } finally {
    await tabs.close();
  }
});

test("a sheet open in tab B blocks the refresh until it is closed", async ({ browser }) => {
  const tabs = await twoTabs(browser, test.info().project.use.baseURL!);
  try {
    // B starts a new entry and stops at the confirm card
    await tabs.b.getByLabel("Ghi một khoản").fill("xe buýt 7k");
    await tabs.b.getByRole("button", { name: "Gửi" }).click();
    await expect(tabs.b.getByText("Xem lại rồi lưu")).toBeVisible();

    await addEntry(tabs.a, "phở gà 60k");
    await expect(tabs.a.getByText("Phở gà").first()).toBeVisible();
    await tabs.b.waitForTimeout(4_000); // well past debounce + realtime latency
    await expect(tabs.b.getByText("Phở gà")).toHaveCount(0);
    await expect(tabs.b.getByText("Xem lại rồi lưu")).toBeVisible();

    await tabs.b.getByRole("dialog").getByRole("button", { name: "Huỷ" }).click();
    await expect(tabs.b.getByText("Xem lại rồi lưu")).toBeHidden();
    await tabs.b.getByLabel("Ghi một khoản").fill(""); // nothing typed left behind
    await tabs.b.getByLabel("Ghi một khoản").blur();
    await expect(tabs.b.getByText("Phở gà").first()).toBeVisible({ timeout: 8_000 });
  } finally {
    await tabs.close();
  }
});

test("the shared demo account does not open a realtime socket", async ({ page }) => {
  const sockets: string[] = [];
  page.on("websocket", (ws) => sockets.push(ws.url()));
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.waitForTimeout(3_000);
  expect(sockets.filter((u) => u.includes("/realtime/v1/"))).toEqual([]);
});
