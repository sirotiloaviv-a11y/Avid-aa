import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getRedis } from "@/lib/redis";

export const dynamic = "force-dynamic";

/** Liveness/readiness probe for Docker and load balancers. Exposes no configuration details. */
export async function GET() {
  let database = "down";
  try { await db.$queryRaw`SELECT 1`; database = "up"; } catch { /* down */ }
  const r = getRedis();
  const redis = r && r.status === "ready" ? "up" : r ? r.status : "not_configured";
  return NextResponse.json({ status: database === "up" ? "ok" : "degraded", database, redis, env: process.env.APP_ENV ?? "development" }, { status: database === "up" ? 200 : 503 });
}
