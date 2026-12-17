import { expect, test } from "@playwright/test";

test("closing a debt sheet returns focus to the button that opened it", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Dùng thử" }).click();
  await expect(page.getByLabel("Ghi một khoản")).toBeVisible();
  await page.goto("/so-no");
  await page.locator("a[href^='/so-no/']:not([href^='/so-no/the/'])").first().click();
  const trigger = page.getByRole("button", { name: /Ghi (nhận )?trả nợ/ });
  for (const close of ["Escape", "Huỷ"]) {
    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    if (close === "Escape") await page.keyboard.press("Escape");
    else
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Huỷ" })
        .click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});
