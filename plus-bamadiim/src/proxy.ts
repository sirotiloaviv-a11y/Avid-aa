import { NextResponse, type NextRequest } from "next/server";

/**
 * Lightweight edge gate: redirects signed-out visitors away from private areas.
 * Real authorization (session validity, roles, record-level scope) happens server-side on every request.
 */
const PRIVATE = ["/dashboard", "/app", "/security"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const hasSession = req.cookies.getAll().some((c) => c.name.includes("authjs.session-token"));
    if (!hasSession) return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/app/:path*", "/security/:path*"] };
