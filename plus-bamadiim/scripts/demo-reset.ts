/** Rebuild the demo environment from scratch. Refuses to run in production. */
import { execSync } from "node:child_process";

if (process.env.APP_ENV === "production") {
  console.error("Refusing to reset: APP_ENV=production");
  process.exit(1);
}
if (!/demo|test|dev|local/i.test(process.env.DATABASE_URL ?? "") && process.env.APP_ENV !== "demo") {
  console.error("Refusing to reset: set APP_ENV=demo to confirm this is a demo database");
  process.exit(1);
}
execSync("npx prisma migrate reset --force --skip-seed", { stdio: "inherit" });
execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
