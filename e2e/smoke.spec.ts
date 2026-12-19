import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.E2E_SHOTS === "1";
const SHOT_DIR = ".superpowers/sdd/2026-12-16-vi-hieu-y/shots";

test.use({ deviceScaleFactor: 2 });

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOT_DIR}/t13-${name}.png` });
}

async function enter(page: Page, text: string) {
  await page.getByLabel("Ghi một khoản").fill(text);
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeVisible();
}

test("smoke: owner-like flow, then demo", async ({ page }) => {
  // login
  await page.goto("/login");
  await page.locator("#email").fill(process.env.E2E_EMAIL!);
  await page.locator("#password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();

  // expense
  await enter(page, "trà sữa 35k");
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Số tiền")).toHaveValue("35.000");
  await expect(sheet.getByRole("combobox").locator("option:checked")).toHaveText("Ăn uống");
  await shot(page, "confirm-card");
  // fresh account: nothing else this month, so the outlook is −35.000đ (the owner has no recurring items)
  const monthNo = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", month: "2-digit" }).format(new Date()));
  await expect(sheet.getByTestId("month-surplus")).toContainText(`Cuối tháng ${monthNo} dự kiến âm −35.000đ`);
  await sheet.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();
  await expect(page.getByText("Trà sữa").first()).toBeVisible();
  await shot(page, "home");

  // loan
  await enter(page, "cho Tuấn mượn 2tr lãi 2%");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();
  await page.goto("/so-no");
  await expect(page.getByText("Tuấn").first()).toBeVisible();
  await expect(page.getByText(/gốc còn 2tr/).first()).toBeVisible();
  await shot(page, "so-no");

  // overpay is refused with the owed amount
  await page.goto("/");
  await enter(page, "Tuấn trả 3tr");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tuấn chỉ còn nợ" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Huỷ" }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();

  // calendar shows the expense with U+2212
  await page.goto("/lich");
  await expect(page.getByText("−35k").first()).toBeVisible();
  await shot(page, "lich");
  // âm lịch in each cell: Tết Bính Ngọ is 17/2/2026
  await page.goto("/lich?m=2026-02");
  await expect(page.getByRole("link", { name: /^Ngày 17, .*âm lịch 1\/1$/ })).toContainText("1/1");

  // thống kê: average per day = month expense (35k, the loan is excluded) / days elapsed in VN
  const day = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit" }).format(new Date()));
  await page.goto("/thong-ke");
  await expect(page.getByText("Trung bình mỗi ngày")).toBeVisible();
  await expect(page.getByText(`chia cho ${day} ngày`)).toBeVisible();
  const avg = Math.round(35000 / day).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  await expect(page.getByTestId("avg-per-day")).toHaveText(`−${avg}đ`);
  await page.goto("/thong-ke?m=2099-01");
  await expect(page.getByText("Trung bình mỗi ngày")).toHaveCount(0);

  // năm view: an income joins the 35k expense; totals, the tile and the link into the month agree
  await page.goto("/");
  await enter(page, "nhận lương 10tr");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();
  await page.goto("/thong-ke");
  await page.getByRole("link", { name: "Năm", exact: true }).click();
  await expect(page).toHaveURL(/v=nam/);
  await expect(page.getByTestId("year-income")).toHaveText("+10.000.000đ");
  await expect(page.getByTestId("year-expense")).toHaveText("−35.000đ");
  await expect(page.getByTestId("year-leftover")).toHaveText("+9.965.000đ");
  await shot(page, "nam");
  const nowMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(new Date());
  const tile = page.getByTestId(`tile-${nowMonth}`);
  await expect(tile).toContainText("+9,97tr");
  await tile.click();
  await expect(page).toHaveURL(new RegExp(`m=${nowMonth}`));
  await expect(page.getByText("Trung bình mỗi ngày")).toBeVisible();
  await page.goto("/thong-ke?v=nam&y=abc");
  await expect(page.getByTestId("year-income")).toHaveText("+10.000.000đ");

  // an owner-only note, to prove the demo account does not see owner data
  await page.goto("/");
  await enter(page, "quà sinh nhật Bống 12k");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeHidden();
  await expect(page.getByText("Bống").first()).toBeVisible();

  // CSV export (same session cookies)
  const csv = await page.request.get("/api/export?format=csv");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Trà sữa");
  // a date range from Cài đặt: nothing logged in 2020
  await page.goto("/cai-dat");
  const csvLink = page.getByRole("link", { name: /Xuất CSV \(Excel\)/ });
  // the inputs only count once the page has hydrated
  await expect(async () => {
    await page.getByLabel("Xuất từ ngày").fill(""); // a value set before hydration is not seen by React
    await page.getByLabel("Xuất từ ngày").fill("2020-01-01");
    await expect(csvLink).toContainText("từ 01/01/2020", { timeout: 1000 });
  }).toPass();
  await page.getByLabel("Xuất đến ngày").fill("2020-12-31");
  const href = (await page.getByRole("link", { name: /Xuất CSV \(Excel\)/ }).getAttribute("href"))!;
  expect(href).toBe("/api/export?format=csv&from=2020-01-01&to=2020-12-31");
  const empty = await page.request.get(href);
  expect(await empty.text()).not.toContain("Trà sữa");
  expect(empty.headers()["content-disposition"]).toContain("2020-01-01_2020-12-31");

  // logout, then demo
  await page.goto("/cai-dat");
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await expect(page.getByText("Bống")).toHaveCount(0);
  await shot(page, "demo-home");

  expect((await page.request.get("/api/export?format=csv")).status()).toBe(403);
  await page.goto("/cai-dat");
  await expect(page.getByText("Bạn đang dùng thử")).toBeVisible();
  await expect(page.getByText("Dữ liệu", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Xuất CSV")).toHaveCount(0);
  await shot(page, "demo-settings");
});
