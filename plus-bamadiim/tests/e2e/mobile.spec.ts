import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { stateFor } from "./helpers";

test.describe("iPhone", () => {
  test("public home fits the screen (no horizontal scroll) and the menu opens", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "פתיחת תפריט" }).click();
    await expect(page.getByRole("navigation", { name: "ניווט נייד" })).toBeVisible();
  });

  test.describe("customer app", () => {
    test.use(fs.existsSync(stateFor("customer")) ? { storageState: stateFor("customer") } : {});
    for (const p of ["/app", "/app/money", "/app/learn", "/app/coach", "/app/profile"]) {
      test(`${p} renders on mobile without horizontal scroll`, async ({ page }) => {
        test.skip(!fs.existsSync(stateFor("customer")), "no demo session");
        const res = await page.goto(p);
        expect(res?.status()).toBe(200);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      });
    }
  });
});
