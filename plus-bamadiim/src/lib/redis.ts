import IORedis, { type Redis } from "ioredis";

const g = globalThis as unknown as { redis?: Redis | null; redisSub?: Redis | null };

/** Shared Redis connection, or null if REDIS_URL is not configured / unreachable. */
export function getRedis(): Redis | null {
  if (g.redis !== undefined) return g.redis;
  const url = process.env.REDIS_URL;
  if (!url) return (g.redis = null);
  const client = new IORedis(url, { maxRetriesPerRequest: 2, lazyConnect: false, enableOfflineQueue: false });
  client.on("error", () => {});
  return (g.redis = client);
}

export function createRedisConnection(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  const c = new IORedis(url, { maxRetriesPerRequest: null });
  c.on("error", () => {});
  return c;
}
