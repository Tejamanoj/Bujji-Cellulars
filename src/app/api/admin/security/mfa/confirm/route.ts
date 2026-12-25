import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpToken,
} from "@/lib/security/totp";
import { handleApiError } from "@/lib/api-helpers";

const confirmSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
});

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "MFA confirmation requires live PostgreSQL connection." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const { code } = confirmSchema.parse(body);

    const dbUser = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: { mfaSecret: true },
    });
    if (!dbUser?.mfaSecret) {
      return NextResponse.json(
        { error: "Start MFA enrollment first." },
        { status: 400 }
      );
    }

    if (!verifyTotpToken(dbUser.mfaSecret, code)) {
      return NextResponse.json(
        { error: "Invalid 6-digit authenticator code." },
        { status: 400 }
      );
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const hashedCodes = recoveryCodes.map(hashRecoveryCode);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: admin.userId },
        data: {
          mfaEnabled: true,
          mfaRecoveryCodes: hashedCodes,
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "ADMIN_MFA_ENABLED",
          entityType: "User",
          entityId: admin.userId,
        },
      }),
    ]);

    return NextResponse.json(
      { ok: true, recoveryCodes },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
