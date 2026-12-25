import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, verifyPassword } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { hashRecoveryCode, verifyTotpToken } from "@/lib/security/totp";
import { handleApiError } from "@/lib/api-helpers";

const disableSchema = z.object({
  currentPassword: z.string().min(1),
  code: z.string().min(6).max(16),
});

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "MFA update requires live PostgreSQL connection." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const { currentPassword, code } = disableSchema.parse(body);

    const dbUser = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: {
        passwordHash: true,
        mfaEnabled: true,
        mfaSecret: true,
        mfaRecoveryCodes: true,
      },
    });
    if (!dbUser || !dbUser.mfaEnabled || !dbUser.mfaSecret) {
      return NextResponse.json(
        { error: "MFA is not currently enabled." },
        { status: 400 }
      );
    }

    if (!(await verifyPassword(currentPassword, dbUser.passwordHash))) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 401 }
      );
    }

    const trimmed = code.trim();
    const codeHash = hashRecoveryCode(trimmed);
    const hashes = Array.isArray(dbUser.mfaRecoveryCodes)
      ? (dbUser.mfaRecoveryCodes as string[])
      : [];
    const ok = /^\d{6}$/.test(trimmed)
      ? verifyTotpToken(dbUser.mfaSecret, trimmed)
      : hashes.includes(codeHash);

    if (!ok) {
      return NextResponse.json(
        { error: "Invalid authenticator or recovery code." },
        { status: 401 }
      );
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: admin.userId },
        data: {
          mfaEnabled: false,
          mfaSecret: null,
          mfaRecoveryCodes: [],
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "ADMIN_MFA_DISABLED",
          entityType: "User",
          entityId: admin.userId,
        },
      }),
    ]);

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
