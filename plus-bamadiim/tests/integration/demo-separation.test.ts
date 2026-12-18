import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

describe("Demo and production are never mixed", () => {
  it("the demo seed refuses to run when APP_ENV=production", async () => {
    const { seedDemo } = await import("../../prisma/seed-demo");
    const prev = process.env.APP_ENV;
    process.env.APP_ENV = "production";
    try { await expect(seedDemo(new PrismaClient())).rejects.toThrow(/production/); }
    finally { process.env.APP_ENV = prev; }
  });

  it("the demo reset script refuses to run in production", () => {
    let code = 0, out = "";
    try { execFileSync("npx", ["tsx", path.resolve(__dirname, "../../scripts/demo-reset.ts")], { env: { ...process.env, APP_ENV: "production" }, stdio: "pipe" }); }
    catch (e) { code = (e as { status: number }).status; out = String((e as { stderr: Buffer }).stderr); }
    expect(code).toBe(1);
    expect(out).toMatch(/Refusing to reset/);
  });

  it("production safety check rejects dev passwords and missing secrets", async () => {
    const { assertProductionSafety } = await import("@/lib/env");
    const prev = { APP_ENV: process.env.APP_ENV, DATABASE_URL: process.env.DATABASE_URL };
    process.env.APP_ENV = "production";
    process.env.DATABASE_URL = "postgresql://plus:plus_dev_local@db/x";
    try { expect(() => assertProductionSafety()).toThrow(/Production safety check failed/); }
    finally { Object.assign(process.env, prev); }
  });
});
