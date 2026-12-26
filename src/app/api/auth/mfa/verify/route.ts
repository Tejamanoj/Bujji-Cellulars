import { isStaffRole } from "@/lib/auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearMfaChallengeCookie,
  getMfaChallengeUser,
  setSessionCookie,
} from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { hashRecoveryCode, verifyTotpToken } from "@/lib/security/totp";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { emitAdminNotification } from "@/lib/notifications/admin-notify";
import { handleApiError } from "@/lib/api-helpers";

const verifySchema = z.object({
  code: z.string().min(6).max(16),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`mfa-verify:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const challenge = await getMfaChallengeUser();
    if (!challenge) {
      return NextResponse.json(
        { error: "MFA challenge expired. Please sign in again." },
        { status: 401 }
      );
    }

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Unable to verify MFA right now." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const { code } = verifySchema.parse(body);

    const dbUser = await prisma.user.findUnique({
      where: { id: challenge.userId },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        sessionVersion: true,
        mfaEnabled: true,
        mfaSecret: true,
        mfaRecoveryCodes: true,
        role: { select: { name: true } },
      },
    });

    if (
      !dbUser ||
      !dbUser.isActive ||
      !isStaffRole(dbUser.role.name) || dbUser.role.name !== challenge.role ||
      dbUser.sessionVersion !== challenge.sessionVersion ||
      !dbUser.mfaEnabled ||
      !dbUser.mfaSecret
    ) {
      await clearMfaChallengeCookie();
      return NextResponse.json(
        { error: "Administrator challenge is no longer valid." },
        { status: 401 }
      );
    }

    const trimmed = code.trim();
    let verified = false;
    let usedRecovery = false;

    if (/^\d{6}$/.test(trimmed.replace(/\s+/g, ""))) {
      verified = verifyTotpToken(dbUser.mfaSecret, trimmed);
    } else {
      const codeHash = hashRecoveryCode(trimmed);
      // Lock the user row inside a transaction so concurrent requests cannot reuse a recovery code
      const consumed = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ mfaRecoveryCodes: unknown }>>`
          SELECT "mfaRecoveryCodes" FROM "User" WHERE "id" = ${dbUser.id} FOR UPDATE
        `;
        const current = rows[0]?.mfaRecoveryCodes;
        const hashes = Array.isArray(current) ? (current as string[]) : [];
        const matchIndex = hashes.indexOf(codeHash);
        if (matchIndex === -1) {
          return false;
        }
        const remaining = hashes.filter((_, idx) => idx !== matchIndex);
        await tx.user.update({
          where: { id: dbUser.id },
          data: { mfaRecoveryCodes: remaining },
        });
        await tx.auditLog.create({
          data: {
            actorId: dbUser.id,
            action: "ADMIN_MFA_RECOVERY_CODE_USED",
            entityType: "User",
            entityId: dbUser.id,
            details: { remainingCodes: remaining.length },
          },
        });
        return true;
      });
      if (consumed) {
        verified = true;
        usedRecovery = true;
      }
    }

    if (!verified) {
      void emitAdminNotification({
        category: "SECURITY",
        title: "Failed Admin MFA Attempt",
        message: "An invalid authenticator or recovery code was submitted.",
        genericTitle: "Admin Security Alert",
        genericBody: "Suspicious admin sign-in activity detected. Sign in to review.",
        targetUrl: "/admin/settings",
        dedupeKey: `sec-mfa:${dbUser.id}:${Math.floor(Date.now() / 60_000)}`,
      });
      return NextResponse.json(
        { error: "Invalid authenticator or recovery code." },
        { status: 401 }
      );
    }

    await clearMfaChallengeCookie();
    const sessionUser = {
      userId: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role.name,
      sessionVersion: dbUser.sessionVersion,
    };
    await setSessionCookie(sessionUser);

    return NextResponse.json(
      { user: sessionUser, usedRecoveryCode: usedRecovery },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
