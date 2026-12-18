/** Central, typed access to environment configuration. Secrets never get logged. */
export const env = {
  appEnv: (process.env.APP_ENV ?? "development") as "development" | "demo" | "production" | "test",
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  isProduction: process.env.APP_ENV === "production",
  isDemo: process.env.APP_ENV === "demo",
  requireStaff2fa: process.env.REQUIRE_STAFF_2FA === "true",
  redisUrl: process.env.REDIS_URL ?? "",
  paymentProvider: process.env.PAYMENT_PROVIDER ?? "sandbox",
};

export function assertProductionSafety() {
  if (process.env.APP_ENV !== "production") return;
  const problems: string[] = [];
  for (const k of ["AUTH_SECRET", "ENCRYPTION_KEY", "DATABASE_URL", "FILE_URL_SIGNING_SECRET"]) {
    if (!process.env[k]) problems.push(`${k} חסר`);
  }
  if (process.env.DATABASE_URL?.includes("plus_dev_local") || process.env.DATABASE_URL?.includes("CHANGE_ME"))
    problems.push("DATABASE_URL משתמש בסיסמת פיתוח");
  if (problems.length) throw new Error(`Production safety check failed: ${problems.join(", ")}`);
}
