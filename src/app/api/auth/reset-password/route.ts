import { isStaffRole } from "@/lib/auth";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCookie, hashPassword } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

const resetSchema = z.object({
  token: z.string().min(32).max(200),
  newPassword: z.string().min(8, "Password must be at least 8 characters.").max(128),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`reset-password:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Password reset service is temporarily unavailable." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const { token, newPassword } = resetSchema.parse(body);

    const tokenHash = crypto
      .createHash("sha256")
      .update(token.trim())
      .digest("hex");

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            isActive: true,
            role: { select: { name: true } },
          },
        },
      },
    });

    if (
      !record ||
      record.usedAt ||
      record.expiresAt.getTime() < Date.now() ||
      !record.user.isActive
    ) {
      return NextResponse.json(
        { error: "This reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    if (isStaffRole(record.user.role.name)) {
      const strong =
        newPassword.length >= 12 &&
        /[A-Z]/.test(newPassword) &&
        /[0-9]/.test(newPassword);
      if (!strong) {
        return NextResponse.json(
          {
            error:
              "Admin passwords require at least 12 characters, one uppercase letter, and one number.",
          },
          { status: 400 }
        );
      }
    }

    const newHash = await hashPassword(newPassword);
    const updated = await prisma.$transaction(async (tx) => {
      // Atomic single-use claim prevents concurrent replay of the same reset token
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        return false;
      }

      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash: newHash,
          sessionVersion: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: record.userId,
          action: "PASSWORD_RESET_COMPLETED",
          entityType: "User",
          entityId: record.userId,
        },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json(
        { error: "This reset link has already been used or expired." },
        { status: 400 }
      );
    }

    await clearSessionCookie();
    return NextResponse.json(
      { ok: true, message: "Password reset successfully. Please sign in again." },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
