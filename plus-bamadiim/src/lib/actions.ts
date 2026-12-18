import { ZodError } from "zod";
import { ForbiddenError } from "./rbac";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Wrap a server action so errors become user-facing Hebrew messages, never stack traces. */
export async function runAction<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "קלט לא תקין" };
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("[action]", (e as Error)?.message);
    return { ok: false, error: "אירעה שגיאה. נסו שוב." };
  }
}

export class UserError extends Error {}
