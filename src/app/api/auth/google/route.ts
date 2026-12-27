import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const cookie = (nonce: string) => "bc_google_" + nonce;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const audience = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!audience) return fail("Google sign-in is unavailable.", 503);
  if (req.headers.get("sec-fetch-site") !== "same-origin" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail("Invalid request.", 403);
  if (!checkRateLimit("google:" + getClientIp(req), 40, 60000).allowed)
    return fail("Please wait a minute and try again.", 429);
  const body = await req.json().catch(() => null);
  if (body?.action === "start") {
    const nonce = crypto.randomUUID();
    const res = NextResponse.json({ nonce });
    res.cookies.set(cookie(nonce), nonce, { httpOnly: true, secure: req.nextUrl.protocol === "https:",
      sameSite: "strict", path: "/", maxAge: 1800 });
    return res;
  }
  const retry = "Google sign-in expired or failed. Refresh this page and try again.";
  if (typeof body?.credential !== "string" || body.credential.length > 8192)
    return fail(retry, 401);
  const verified = await jwtVerify(body.credential, keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience, algorithms: ["RS256"], requiredClaims: ["exp", "iat", "sub"], maxTokenAge: "10m",
  }).catch(() => null);
  const claims = verified?.payload;
  const nonce = claims?.nonce;
  if (typeof nonce !== "string" || !/^[a-f0-9-]{36}$/.test(nonce) ||
      req.cookies.get(cookie(nonce))?.value !== nonce || !claims || !claims.sub || claims.email_verified !== true ||
      typeof claims.email !== "string" || !claims.email.trim() ||
      (claims.azp && claims.azp !== audience)) return fail(retry, 401);
  const googleSub = claims.sub;
  const email = claims.email.trim().toLowerCase();
  const conflict = "Please use your existing sign-in method for this account.";
  try {
    const existing = await prisma.user.findUnique({ where: { googleSub }, include: { role: true } });
    if (!existing && await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } }, select: { id: true },
    })) return fail(conflict, 409);
    const user = existing ?? await prisma.user.create({
      data: {
        googleSub, email,
        name: (typeof claims.name === "string" && claims.name.trim().slice(0, 80)) || "Customer",
        passwordHash: await hashPassword(crypto.randomUUID() + crypto.randomUUID()),
        role: { connect: { name: "CUSTOMER" } }, customerProfile: { create: {} },
      }, include: { role: true },
    });
    if (!user.isActive || user.role.name !== "CUSTOMER" || user.mfaEnabled || user.email !== email)
      return fail(conflict, 403);
    await setSessionCookie({ userId: user.id, email, name: user.name, role: "CUSTOMER",
      sessionVersion: user.sessionVersion });
    const response = NextResponse.json({ created: !existing, user: { role: "CUSTOMER" } });
    response.cookies.delete(cookie(nonce));
    return response;
  } catch {
    return fail("Could not complete Google sign-in. Please try again.", 503);
  }
}
