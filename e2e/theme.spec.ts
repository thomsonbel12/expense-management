import { expect, test } from "@playwright/test";

test("stored dark theme is applied before first paint", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vhy-theme", "dark"));
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
});

test("auto follows the phone; picking Sáng in Cài đặt sticks across reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");

  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/cai-dat");
  await page.getByText("Sáng", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
});
