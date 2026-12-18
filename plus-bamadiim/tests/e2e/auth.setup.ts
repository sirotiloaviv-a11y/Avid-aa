import { test as setup, expect } from "@playwright/test";
import fs from "node:fs";
import { demoCreds, ROLE_ACCOUNTS, STATE_DIR, stateFor } from "./helpers";

setup("sign in once per role", async ({ page }) => {
  const creds = demoCreds();
  setup.skip(!creds.length, "demo credentials file missing — run the demo seed first");
  fs.mkdirSync(STATE_DIR, { recursive: true });
  for (const [role, email] of Object.entries(ROLE_ACCOUNTS)) {
    const c = creds.find((x) => x.email === email);
    if (!c) continue;
    await page.context().clearCookies();
    await page.goto("/login");
    await page.fill("#email", c.email);
    await page.fill("#password", c.password);
    await page.click("button[type=submit]");
    await expect(page).not.toHaveURL(/\/login/);
    await page.context().storageState({ path: stateFor(role) });
  }
});
