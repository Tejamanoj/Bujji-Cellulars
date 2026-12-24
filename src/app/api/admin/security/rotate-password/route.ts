import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearSessionCookie,
  hashPassword,
  requireAdmin,
  verifyPassword,
} from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const rotateSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(12, "New admin password must be at least 12 characters")
    .max(128)
    .regex(/[A-Z]/, "Include at least one uppercase letter")
    .regex(/[0-9]/, "Include at least one number"),
});

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = rotateSchema.parse(body);

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Password rotation requires live PostgreSQL connection." },
        { status: 503 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: admin.userId } });
    if (!user) {
      return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
    }

    const valid = await verifyPassword(parsed.currentPassword, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 401 }
      );
    }

    const newHash = await hashPassword(parsed.newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: admin.userId },
        data: {
          passwordHash: newHash,
          sessionVersion: { increment: 1 },
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "ADMIN_PASSWORD_ROTATED_GLOBAL_SIGNOUT",
          entityType: "User",
          entityId: admin.userId,
        },
      }),
    ]);

    await clearSessionCookie();
    return NextResponse.json(
      { ok: true, message: "Password rotated. Please sign in again." },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
