import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ForbiddenError } from "./rbac";

/** Reject cross-site state-changing requests (CSRF defence for JSON API routes). */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients; still require auth
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new ForbiddenError("Cross-origin request blocked");
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    throw new ForbiddenError("Invalid origin");
  }
}

export function apiError(e: unknown) {
  if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
  if (e instanceof ZodError) return NextResponse.json({ error: "קלט לא תקין", issues: e.issues.map((i) => ({ path: i.path, message: i.message })) }, { status: 400 });
  console.error("[api]", (e as Error)?.message);
  return NextResponse.json({ error: "שגיאת שרת" }, { status: 500 });
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
