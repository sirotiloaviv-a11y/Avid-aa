import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGES = ["/", "/plans", "/plans/plus-savings", "/plans/plus-income", "/plans/plus-premium", "/about", "/faq", "/contact", "/quiz", "/privacy", "/terms", "/cancellation", "/accessibility", "/login", "/register"];

test.describe("Public website", () => {
  for (const p of PAGES) {
    test(`${p} renders RTL without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const res = await page.goto(p);
      expect(res?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("h1").first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test("home hero has the exact copy and both CTAs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("השחרור שלך מתחיל היום");
    await expect(page.getByText("לומדים לנהל את הכסף, לפתח מיומנויות ולהתכונן לעתיד הכלכלי שלך כבר במהלך השירות.")).toBeVisible();
    await expect(page.getByRole("link", { name: /בדיקת התאמה בחינם/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "לצפייה במסלולים" })).toBeVisible();
  });

  test("plans show live prices", async ({ page }) => {
    await page.goto("/plans");
    for (const name of ["פלוס בחיסכון", "פלוס בהכנסה", "פלוס פרימיום"]) await expect(page.getByRole("heading", { name }).first()).toBeVisible();
    await expect(page.getByText("₪149").first()).toBeVisible();
  });

  test("legal pages are marked as drafts requiring professional review", async ({ page }) => {
    for (const p of ["/privacy", "/terms", "/cancellation", "/accessibility"]) {
      await page.goto(p);
      await expect(page.getByRole("note")).toContainText("דורשת בדיקה");
    }
  });

  test("no fabricated testimonials", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("רק המלצות אמיתיות")).toBeVisible();
  });

  for (const p of ["/", "/plans", "/quiz", "/contact", "/login"]) {
    test(`${p} has no serious accessibility violations (axe)`, async ({ page }) => {
      await page.goto(p);
      // @axe-core/playwright types its Page against playwright-core; the runtime object is identical.
      const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(["wcag2a", "wcag2aa"]).analyze();
      const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test("fit quiz recommends a plan and sends the lead to the CRM", async ({ page }) => {
    await page.goto("/quiz?utm_source=e2e&utm_campaign=e2e-test");
    await page.getByRole("checkbox", { name: "לחסוך למטרה" }).click();
    await page.getByRole("button", { name: /הבא/ }).click();
    for (const t of ["בדרך כלל במינוס", "פחות מעניין כרגע", "פעם בחודש מספיקה", "עד שעה"]) await page.getByRole("radio", { name: t }).click();
    await expect(page.getByRole("heading", { name: "פלוס בחיסכון" })).toBeVisible();
    await page.fill("#lf-fn", "בדיקה");
    await page.fill("#lf-ln", "אוטומטית");
    await page.fill("#lf-ph", `05${String(Date.now()).slice(-8)}`);
    await page.getByLabel(/מדיניות הפרטיות/).check();
    await page.getByRole("button", { name: "שלחו לי את ההתאמה" }).click();
    await expect(page.getByText("תודה! קיבלנו את הפרטים")).toBeVisible();
  });
});
