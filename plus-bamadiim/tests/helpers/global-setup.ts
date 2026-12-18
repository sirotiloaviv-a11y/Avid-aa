import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { loadTestEnv } from "./load-env";

/**
 * Prepare the TEST database (never the main one): apply migrations non-destructively and upsert the
 * base catalog (roles, permissions, plans, agents). Tests create their own uniquely-named fixtures,
 * so no data wipe is needed and assertions never depend on global counts.
 */
export default async function setup() {
  loadTestEnv();
  execSync("npx prisma migrate deploy", { stdio: "ignore", env: { ...process.env } });
  const { seedBase } = await import("../../prisma/seed-base");
  const db = new PrismaClient();
  await seedBase(db);
  await db.$disconnect();
}
