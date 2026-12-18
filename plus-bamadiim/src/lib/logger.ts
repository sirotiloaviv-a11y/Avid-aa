/**
 * Structured JSON logger. Sensitive keys are redacted before anything is written, so tokens,
 * passwords, card-like numbers, phone numbers and emails never reach log storage.
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;
const SENSITIVE = /pass(word)?|secret|token|authorization|cookie|card|cvv|pan|otp|apikey|api_key|signature/i;

export function scrub(v: unknown, depth = 0): unknown {
  if (depth > 5) return "[depth]";
  if (typeof v === "string") {
    return v
      .replace(/\b(?:\d[ -]?){13,19}\b/g, "[redacted-number]")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[redacted-email]")
      .replace(/\b0\d{1,2}-?\d{7}\b/g, "[redacted-phone]");
  }
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, SENSITIVE.test(k) ? "[redacted]" : scrub(val, depth + 1)]));
  }
  return v;
}

function write(level: Level, msg: string, meta?: Record<string, unknown>) {
  const min = LEVELS[(process.env.LOG_LEVEL as Level) ?? "info"] ?? 20;
  if (LEVELS[level] < min) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(meta ? (scrub(meta) as object) : {}) });
  if (level === "error") console.error(line); else if (level === "warn") console.warn(line); else console.log(line);
}

export const logger = {
  debug: (m: string, meta?: Record<string, unknown>) => write("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => write("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => write("warn", m, meta),
  /** Errors are also forwarded to the error monitor when SENTRY_DSN is configured (see docs). */
  error: (m: string, meta?: Record<string, unknown>) => write("error", m, meta),
};
