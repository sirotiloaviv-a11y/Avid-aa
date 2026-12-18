import { db } from "./db";

const SECRET_KEYS = /pass(word)?|secret|token|cvv|card|otp|code|authorization|apikey|api_key/i;

/** Remove sensitive fields before persisting to the audit log. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEYS.test(k) ? "[REDACTED]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

export async function audit(entry: {
  actorId?: string | null;
  actorType?: "USER" | "SYSTEM" | "AI_AGENT" | "WEBHOOK";
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: unknown;
  ipHash?: string | null;
}) {
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorType: entry.actorType ?? "USER",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        meta: entry.meta === undefined ? undefined : (redact(entry.meta) as object),
        ipHash: entry.ipHash ?? null,
      },
    });
  } catch (e) {
    // Never let audit failures crash the request; log without payload.
    console.error("[audit] failed to write", entry.action, (e as Error).message);
  }
}
