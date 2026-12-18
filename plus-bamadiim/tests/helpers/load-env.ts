import fs from "node:fs";
import path from "node:path";

/** Load .env (without overriding) and point DATABASE_URL at the isolated TEST database. */
export function loadTestEnv() {
  const file = path.resolve(__dirname, "../../.env");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required for tests");
  if (testUrl === process.env.DATABASE_URL_ORIGINAL) throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL");
  if (!/test/i.test(testUrl)) throw new Error("Refusing to run tests: TEST_DATABASE_URL must point to a *test* database");
  process.env.DATABASE_URL = testUrl;
  process.env.APP_ENV = "test";
  process.env.PAYMENT_PROVIDER = "sandbox";
  process.env.PAYMENT_WEBHOOK_SECRET ||= "test-webhook-secret";
  process.env.AUTH_SECRET ||= "test-auth-secret-test-auth-secret";
  process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
  process.env.FILE_URL_SIGNING_SECRET ||= "test-file-secret";
  process.env.LOG_LEVEL = "error";
  // Never reach real external services from tests.
  for (const k of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CEO_CHAT_ID", "CARDCOM_TERMINAL", "TRANZILA_TERMINAL", "SMTP_URL", "S3_ENDPOINT"]) delete process.env[k];
}
