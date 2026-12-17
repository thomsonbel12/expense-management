import { mkdirSync } from "node:fs";
import { expect, test, type CDPSession, type Page } from "@playwright/test";

test.use({ deviceScaleFactor: 2, hasTouch: true });
const SHOTS = ".superpowers/sheet-swipe";

async function openDebtSheet(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/so-no");
  await page.locator("a[href^='/so-no/']:not([href^='/so-no/the/'])").first().click();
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
  await page.locator("a[href^='/so-no/']:not([href^='/so-no/the/'])").first().click();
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

/** Real touch input through the browser's input pipeline (CDP), so touch-action and scroll takeover apply. */
async function touchDrag(page: Page, from: { x: number; y: number }, dy: number, steps: number, gapMs: number, stampMs?: number) {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const pt = (y: number) => [{ x: from.x, y }];
  // stampMs fixes the gesture's own clock (ms between moves), so a velocity test does not depend on machine load
  const t0 = Date.now() / 1000;
  const stamp = (i: number) => (stampMs ? { timestamp: t0 + (i * stampMs) / 1000 } : {});
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(from.y), ...stamp(0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(from.y + (dy * i) / steps), ...stamp(i) });
    if (gapMs) await page.waitForTimeout(gapMs);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], ...stamp(steps + 1) });
  await cdp.detach();
}
const center = async (loc: import("@playwright/test").Locator) => {
  const b = (await loc.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const scrollTopOf = (page: Page) => page.getByRole("dialog").evaluate((d) => d.scrollTop);
const dialogTransform = (page: Page) => page.getByRole("dialog").evaluate((d) => (d as HTMLElement).style.transform);

test("touch: a body drag at scrollTop 0 closes the sheet and focus returns", async ({ page }) => {
  const trigger = await openDebtSheet(page);
  const text = page.getByRole("dialog").getByText(/Còn nợ/).first();
  await touchDrag(page, await center(text), 320, 10, 20);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("touch: a short fast flick closes by velocity", async ({ page }) => {
  await openDebtSheet(page);
  const h = (await page.getByRole("dialog").boundingBox())!.height;
  const text = page.getByRole("dialog").getByText(/Còn nợ/).first();
  const dy = Math.round(h * 0.2); // under a quarter of the height
  await touchDrag(page, await center(text), dy, 5, 0, 8); // about 1.2 px/ms
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("touch: a touch that starts on an input does not drag the sheet", async ({ page }) => {
  await openDebtSheet(page);
  const input = page.getByRole("dialog").getByLabel("Số tiền");
  await touchDrag(page, await center(input), 300, 10, 20);
  await page.waitForTimeout(400);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await dialogTransform(page)).toBe("");
});

test("touch: a sheet taller than the screen scrolls inside, and a downward drag below the top scrolls back instead of closing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 300 });
  await openDebtSheet(page);
  const text = page.getByRole("dialog").getByText(/Còn nợ/).first();
  const at = await center(text);
  expect(await scrollTopOf(page)).toBe(0);
  await touchDrag(page, at, -140, 8, 20); // finger up: content scrolls
  await page.waitForTimeout(500);
  const scrolled = await scrollTopOf(page);
  expect(scrolled).toBeGreaterThan(20);
  await touchDrag(page, { x: at.x, y: 100 }, 60, 6, 20); // finger down, but not to the top
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await dialogTransform(page)).toBe("");
  expect(await scrollTopOf(page)).toBeLessThan(scrolled);
  expect(await scrollTopOf(page)).toBeGreaterThan(0);
});

test("touch: a swipe on the confirm card is refused while a save is pending", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.getByLabel("Ghi một khoản").fill("trà sữa 35k");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(page.getByText("Xem lại rồi lưu")).toBeVisible();
  await page.waitForTimeout(400);
  // hold the save (a server action POST) so the card stays pending
  await page.route("**/*", async (route) => {
    const r = route.request();
    if (r.method() === "POST" && r.headers()["next-action"]) await new Promise(() => {});
    else await route.continue();
  });
  await page.getByRole("dialog").getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Đang lưu…" })).toBeVisible();
  const grip = page.locator("[data-sheet-grip]").first();
  const before = (await page.getByRole("dialog").boundingBox())!.y;
  await touchDrag(page, await center(grip), 500, 10, 20);
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await page.getByRole("dialog").boundingBox())!.y).toBeCloseTo(before, 0);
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
