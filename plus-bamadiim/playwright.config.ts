import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against a running app (default http://localhost:3000, demo environment).
 * Start it first (`npm run dev` or `npm start`); set E2E_BASE_URL to target another host.
 * Logins happen once per role in auth.setup.ts and are reused (the login endpoint is rate limited).
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", locale: "he-IL", timezoneId: "Asia/Jerusalem", trace: "off" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"], testIgnore: /mobile\.spec\.ts/ },
    { name: "iphone", use: { ...devices["iPhone 13"], browserName: "chromium" }, dependencies: ["setup"], testMatch: /mobile\.spec\.ts/ },
  ],
});
