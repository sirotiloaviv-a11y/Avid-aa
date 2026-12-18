import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { stateFor } from "./helpers";

const as = (role: string) => {
  const f = stateFor(role);
  return fs.existsSync(f) ? { storageState: f } : {};
};

test.describe("Signed-out users", () => {
  for (const p of ["/dashboard", "/dashboard/finance", "/app", "/app/money"]) {
    test(`${p} redirects to login`, async ({ page }) => {
      await page.goto(p);
      await expect(page).toHaveURL(/\/login/);
    });
  }
});

test.describe("CEO", () => {
  test.use(as("ceo"));
  test("dashboard greets the CEO and shows KPIs and charts", async ({ page }) => {
    test.skip(!fs.existsSync(stateFor("ceo")), "no demo session");
    await page.goto("/dashboard");
    // The greeting follows Israel time of day ("בוקר טוב" in the morning).
    await expect(page.getByText(/(בוקר טוב|צהריים טובים|ערב טוב|לילה טוב) אביב, הנה מה שקורה בחברה שלך היום/)).toBeVisible();
    await expect(page.locator(".recharts-surface").first()).toBeVisible();
    await expect(page.getByText("סביבת הדגמה").first()).toBeVisible();
  });
  for (const p of ["/dashboard/crm", "/dashboard/finance", "/dashboard/finance/expenses", "/dashboard/billing", "/dashboard/hr", "/dashboard/marketing", "/dashboard/support", "/dashboard/ai", "/dashboard/simulator", "/dashboard/settings", "/dashboard/audit", "/dashboard/lms", "/dashboard/goals", "/dashboard/commissions"]) {
    test(`CEO can open ${p}`, async ({ page }) => {
      test.skip(!fs.existsSync(stateFor("ceo")), "no demo session");
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const res = await page.goto(p);
      expect(res?.status()).toBe(200);
      await expect(page).toHaveURL(new RegExp(p.replace(/\//g, "\\/")));
      expect(errors).toEqual([]);
    });
  }
  test("simulator is labeled as a forecast", async ({ page }) => {
    test.skip(!fs.existsSync(stateFor("ceo")), "no demo session");
    await page.goto("/dashboard/simulator");
    await expect(page.getByText(/תחזית/).first()).toBeVisible();
  });
});

test.describe("Sales rep cannot see CEO data", () => {
  test.use(as("rep"));
  for (const p of ["/dashboard", "/dashboard/finance", "/dashboard/billing", "/dashboard/hr", "/dashboard/settings", "/dashboard/audit", "/dashboard/ai"]) {
    test(`rep is denied ${p}`, async ({ page }) => {
      test.skip(!fs.existsSync(stateFor("rep")), "no demo session");
      await page.goto(p);
      await expect(page).toHaveURL(/denied=1/);
    });
  }
});

test.describe("Coach", () => {
  test.use(as("coach"));
  test("is denied CRM and finance, sees own clients", async ({ page }) => {
    test.skip(!fs.existsSync(stateFor("coach")), "no demo session");
    for (const p of ["/dashboard/crm", "/dashboard/finance"]) { await page.goto(p); await expect(page).toHaveURL(/denied=1/); }
    await page.goto("/dashboard/coach");
    await expect(page.getByRole("heading").first()).toBeVisible();
  });
});

test.describe("Customer", () => {
  test.use(as("customer"));
  test("cannot open the staff dashboard", async ({ page }) => {
    test.skip(!fs.existsSync(stateFor("customer")), "no demo session");
    await page.goto("/dashboard/finance");
    await expect(page).not.toHaveURL(/\/dashboard\/finance$/);
  });
  test("cancellation is one clear step from the profile", async ({ page }) => {
    test.skip(!fs.existsSync(stateFor("customer")), "no demo session");
    await page.goto("/app/profile");
    await expect(page.getByRole("button", { name: /ביטול מנוי/ }).first()).toBeVisible();
  });
});
