import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { RoleType } from "@/types/domain";

export const SESSION_COOKIE_NAME = "bujji_session";
export const MFA_CHALLENGE_COOKIE_NAME = "bujji_mfa_challenge";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? "bujji-cellulars-local-dev-secret-change-in-production"
      : "");
  if (!secret) {
    throw new Error("AUTH_SECRET environment variable must be set in production.");
  }
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: RoleType;
  sessionVersion?: number;
  jti?: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  const exp = payload.role === "ADMIN" ? "8h" : "7d";
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "CUSTOMER" && payload.role !== "ADMIN")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      sessionVersion:
        typeof payload.sessionVersion === "number"
          ? payload.sessionVersion
          : undefined,
      jti: typeof payload.jti === "string" ? payload.jti : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  payload: SessionPayload,
  reqMeta?: { userAgent?: string | null; deviceLabel?: string | null }
): Promise<void> {
  let finalPayload: SessionPayload = payload;
  if (payload.role === "ADMIN") {
    const jti = payload.jti || crypto.randomUUID();
    finalPayload = { ...payload, jti };
    try {
      const { isDatabaseAvailable, prisma } = await import("@/lib/db");
      if (await isDatabaseAvailable()) {
        const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
        await prisma.adminSession.create({
          data: {
            userId: payload.userId,
            jti,
            sessionVersion: payload.sessionVersion ?? 1,
            deviceLabel: reqMeta?.deviceLabel?.slice(0, 80) || "Admin Browser",
            userAgent: reqMeta?.userAgent?.slice(0, 240) || null,
            expiresAt,
          },
        });
      }
    } catch {
      // Do not crash login if session table isn't migrated yet
    }
  }

  const token = await createSessionToken(finalPayload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: payload.role === "ADMIN" ? 60 * 60 * 8 : 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export interface MfaChallengePayload {
  userId: string;
  email: string;
  name: string;
  role: RoleType;
  sessionVersion: number;
  purpose: "mfa_challenge";
}

export async function createMfaChallengeToken(
  payload: Omit<MfaChallengePayload, "purpose">
): Promise<string> {
  return new SignJWT({ ...payload, purpose: "mfa_challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(getSecretKey());
}

export async function setMfaChallengeCookie(
  payload: Omit<MfaChallengePayload, "purpose">
): Promise<void> {
  const token = await createMfaChallengeToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(MFA_CHALLENGE_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 5,
  });
}

export async function getMfaChallengeUser(): Promise<MfaChallengePayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(MFA_CHALLENGE_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      payload.purpose !== "mfa_challenge" ||
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      payload.role !== "ADMIN" ||
      typeof payload.sessionVersion !== "number"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      sessionVersion: payload.sessionVersion,
      purpose: "mfa_challenge",
    };
  } catch {
    return null;
  }
}

export async function clearMfaChallengeCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(MFA_CHALLENGE_COOKIE_NAME);
}

export async function requireUser(): Promise<SessionPayload> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<SessionPayload> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  if (user.role !== "ADMIN") {
    throw new AuthError("Administrator privileges required", 403);
  }
  if (typeof user.sessionVersion !== "number") {
    throw new AuthError(
      "Admin session is missing version metadata. Please sign in again.",
      401
    );
  }

  // Enforce global session invalidation across all devices after password rotation
  const { isDatabaseAvailable, prisma } = await import("@/lib/db");
  const dbReady = await isDatabaseAvailable();
  if (!dbReady) {
    if (process.env.NODE_ENV === "production") {
      throw new AuthError(
        "Unable to verify administrator session right now.",
        503
      );
    }
    return user;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.userId },
    select: {
      isActive: true,
      sessionVersion: true,
      role: { select: { name: true } },
    },
  });
  if (!dbUser || !dbUser.isActive || dbUser.role.name !== "ADMIN") {
    throw new AuthError("Administrator session is no longer valid", 401);
  }
  if (dbUser.sessionVersion !== user.sessionVersion) {
    throw new AuthError(
      "Session expired due to password rotation. Please sign in again.",
      401
    );
  }

  // Enforce server-side AdminSession revocation, 8h absolute max, and idle timeout
  if (user.jti) {
    try {
      const [session, settings] = await Promise.all([
        prisma.adminSession.findUnique({
          where: { jti: user.jti },
          select: { revokedAt: true, expiresAt: true, lastActivityAt: true },
        }),
        prisma.storeSettings.findUnique({
          where: { id: "default" },
          select: { adminSessionTimeoutMinutes: true },
        }),
      ]);
      if (session) {
        const nowMs = Date.now();
        if (session.revokedAt) {
          throw new AuthError("Your admin session has been signed out.", 401);
        }
        if (session.expiresAt.getTime() <= nowMs) {
          throw new AuthError(
            "Maximum session duration (8 hours) reached. Please sign in again.",
            401
          );
        }
        const timeoutMinutes = settings?.adminSessionTimeoutMinutes ?? 30;
        if (nowMs - session.lastActivityAt.getTime() > timeoutMinutes * 60_000) {
          await prisma.adminSession.updateMany({
            where: { jti: user.jti, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          throw new AuthError(
            "Your session expired due to inactivity. Please sign in again.",
            401
          );
        }
      }
    } catch (err) {
      if (err instanceof AuthError) throw err;
    }
  }

  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
