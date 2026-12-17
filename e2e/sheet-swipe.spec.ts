import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.use({ deviceScaleFactor: 2, hasTouch: true });
const SHOTS = ".superpowers/sheet-swipe";

async function openDebtSheet(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/so-no");
  await page.locator("a[href^='/so-no/']").first().click();
  const trigger = page.getByRole("button", { name: /Ghi (nhận )?trả nợ/ });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(400); // the slide-up animation
  return trigger;
}

/** A finger drag on the handle, as pointer events (works for touch emulation and mouse alike). */
async function dragHandle(page: Page, dy: number, steps = 8) {
  const box = (await page.locator("[data-sheet-grip]").first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + 6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x, y + (dy * i) / steps);
    await page.waitForTimeout(40);
  }
  return () => page.mouse.up();
}

test("dragging the handle down past a quarter closes the sheet and focus returns to the trigger", async ({ page }) => {
  const trigger = await openDebtSheet(page);
  const h = (await page.getByRole("dialog").boundingBox())!.height;
  const release = await dragHandle(page, h * 0.4);
  await release();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("a short drag springs back and the sheet stays open", async ({ page }) => {
  await openDebtSheet(page);
  const h = (await page.getByRole("dialog").boundingBox())!.height;
  const before = (await page.getByRole("dialog").boundingBox())!.y;
  const release = await dragHandle(page, h * 0.1, 4);
  const mid = (await page.getByRole("dialog").boundingBox())!.y;
  expect(mid).toBeGreaterThan(before + 10);
  await page.waitForTimeout(500); // slow release: velocity stays low
  await release();
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await page.getByRole("dialog").boundingBox())!.y).toBeCloseTo(before, 0);
});

test("the page behind does not scroll while a sheet is open, and scrolls again after", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/so-no");
  await page.locator("a[href^='/so-no/']").first().click();
  await expect(page.getByRole("button", { name: /Ghi (nhận )?trả nợ/ })).toBeVisible();
  await page.waitForTimeout(800); // after the route settles and resets its scroll
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 120);
  });
  const y0 = await page.evaluate(() => window.scrollY);
  expect(y0).toBeGreaterThan(0);
  const trigger = page.getByRole("button", { name: /Ghi (nhận )?trả nợ/ });
  const top = async () => (await trigger.boundingBox())!.y;
  const top0 = await top();
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // the page is pinned (body fixed), so what matters is that its content did not move
  expect(await top()).toBeCloseTo(top0, 0);
  await page.mouse.move(195, 100);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(200);
  expect(await top()).toBeCloseTo(top0, 0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y0);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0);
});

test("screenshots: rest night, mid-drag night, rest day", async ({ page }) => {
  test.skip(process.env.E2E_SHOTS !== "1", "set E2E_SHOTS=1");
  mkdirSync(SHOTS, { recursive: true });
  await openDebtSheet(page);
  const set = (t: string) => page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), t);
  await set("dark");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/rest-night.png` });
  const h = (await page.getByRole("dialog").boundingBox())!.height;
  await dragHandle(page, h * 0.2);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/drag-night.png` });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await set("light");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/rest-day.png` });
});
