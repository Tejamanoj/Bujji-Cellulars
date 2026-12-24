import { NextResponse } from "next/server";

/**
 * Verifies same-origin for state-changing requests (POST/PUT/PATCH/DELETE)
 * to complement SameSite=Lax HTTP-only cookies against CSRF attacks.
 */
export function verifySameOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / server-to-server calls
  try {
    const originHost = new URL(origin).host;
    const reqHost =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      new URL(req.url).host;
    return originHost === reqHost;
  } catch {
    return false;
  }
}

export function csrfForbiddenResponse() {
  return NextResponse.json(
    { error: "Cross-origin request blocked by CSRF protection." },
    { status: 403 }
  );
}
