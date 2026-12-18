/**
 * Background worker: scheduled jobs via BullMQ repeatable jobs (Asia/Jerusalem).
 * Run: npm run worker. Multiple workers are safe: BullMQ dedupes repeatables, and each job
 * is idempotent (unique payment references, idempotency keys, conditional updates).
 * Without Redis it falls back to a single-process minute ticker (development only).
 */
import { Queue, Worker } from "bullmq";
import { createRedisConnection } from "../lib/redis";
import { JOBS, SCHEDULES, type JobName } from "../lib/jobs";
import { logger } from "../lib/logger";
import { assertProductionSafety } from "../lib/env";

const QUEUE = "plus-scheduled";
const TZ = "Asia/Jerusalem";

async function run(name: JobName) {
  const started = Date.now();
  try {
    const result = await JOBS[name]();
    logger.info("job done", { job: name, ms: Date.now() - started, result: JSON.parse(JSON.stringify(result ?? null)) });
    return result;
  } catch (e) {
    logger.error("job failed", { job: name, error: (e as Error).message });
    throw e;
  }
}

/** Minimal cron matcher for the fallback ticker (supports "*", "*\/n", numbers and lists). */
function matches(expr: string, d: Date) {
  const local = new Date(d.toLocaleString("en-US", { timeZone: TZ }));
  const vals = [local.getMinutes(), local.getHours(), local.getDate(), local.getMonth() + 1, local.getDay()];
  return expr.split(" ").every((f, i) => f === "*" || f.split(",").some((part) => (part.startsWith("*/") ? vals[i] % Number(part.slice(2)) === 0 : Number(part) === vals[i])));
}

async function main() {
  assertProductionSafety();
  const once = process.argv.find((a) => a.startsWith("--run="))?.slice(6) as JobName | undefined;
  if (once) {
    if (!(once in JOBS)) throw new Error(`Unknown job ${once}. Known: ${Object.keys(JOBS).join(", ")}`);
    await run(once);
    process.exit(0);
  }

  const connection = createRedisConnection();
  if (!connection) {
    if (process.env.APP_ENV === "production") throw new Error("REDIS_URL is required in production");
    logger.warn("REDIS_URL not set — using in-process ticker (dev only)");
    const tick = async () => { for (const [name, cron] of Object.entries(SCHEDULES)) if (matches(cron, new Date())) await run(name as JobName).catch(() => {}); };
    setInterval(tick, 60_000);
    return;
  }

  const queue = new Queue(QUEUE, { connection });
  // Job schedulers are upserted by id (one per job, deduped across workers); stale ones are removed.
  for (const s of await queue.getJobSchedulers()) if (s.key && !(s.key in SCHEDULES)) await queue.removeJobScheduler(s.key);
  for (const [name, pattern] of Object.entries(SCHEDULES)) {
    await queue.upsertJobScheduler(name, { pattern, tz: TZ }, { name, data: {}, opts: { removeOnComplete: 100, removeOnFail: 500, attempts: 3, backoff: { type: "exponential", delay: 30_000 } } });
  }
  const worker = new Worker(QUEUE, async (job) => run(job.name as JobName), { connection: createRedisConnection()!, concurrency: 2 });
  worker.on("failed", (job, err) => logger.error("job attempt failed", { job: job?.name, attempt: job?.attemptsMade, error: err.message }));
  logger.info("worker started", { jobs: Object.keys(SCHEDULES).length });

  const shutdown = async () => { logger.info("worker stopping"); await worker.close(); await queue.close(); process.exit(0); };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((e) => { logger.error("worker crashed", { error: (e as Error).message }); process.exit(1); });
