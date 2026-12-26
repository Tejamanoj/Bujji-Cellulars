import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearSessionCookie,
  invalidateAdminTimeoutCache,
  requireAdmin,
} from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  ALLOWED_SESSION_TIMEOUT_MINUTES,
  DEFAULT_SESSION_TIMEOUT_MINUTES,
} from "@/lib/notifications/types";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const timeoutSchema = z.object({
  timeoutMinutes: z
    .number()
    .refine(
      (n) => (ALLOWED_SESSION_TIMEOUT_MINUTES as readonly number[]).includes(n),
      "Invalid timeout option."
    ),
});

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Session service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const now = new Date();
    const [sessions, settings] = await Promise.all([
      prisma.adminSession.findMany({
        where: {
          userId: admin.userId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: {
          id: true,
          jti: true,
          deviceLabel: true,
          issuedAt: true,
          lastActivityAt: true,
          expiresAt: true,
        },
        orderBy: { lastActivityAt: "desc" },
      }),
      prisma.storeSettings.findUnique({
        where: { id: "default" },
        select: { adminSessionTimeoutMinutes: true },
      }),
    ]);

    return NextResponse.json(
      {
        timeoutMinutes:
          settings?.adminSessionTimeoutMinutes ?? DEFAULT_SESSION_TIMEOUT_MINUTES,
        sessions: sessions.map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel || "Admin Browser",
          issuedAt: s.issuedAt.toISOString(),
          lastActivityAt: s.lastActivityAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          isCurrent: Boolean(admin.jti && s.jti === admin.jti),
        })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Session service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: "HEARTBEAT" | "LOGOUT_ALL" | "REVOKE_ONE";
      sessionId?: string;
    };

    if (body.action === "LOGOUT_ALL") {
      await prisma.$transaction([
        prisma.adminSession.updateMany({
          where: { userId: admin.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
        prisma.user.update({
          where: { id: admin.userId },
          data: { sessionVersion: { increment: 1 } },
        }),
        prisma.auditLog.create({
          data: {
            actorId: admin.userId,
            action: "ADMIN_LOGOUT_ALL_DEVICES",
            entityType: "User",
            entityId: admin.userId,
          },
        }),
      ]);
      await clearSessionCookie();
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    if (body.action === "REVOKE_ONE" && body.sessionId) {
      await prisma.adminSession.updateMany({
        where: { id: body.sessionId, userId: admin.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    // Genuine user-activity heartbeat (NEVER called by background notification polls)
    if (admin.jti) {
      await prisma.adminSession.updateMany({
        where: { jti: admin.jti, revokedAt: null },
        data: { lastActivityAt: new Date() },
      });
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Session service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const body = await req.json();
    const { timeoutMinutes } = timeoutSchema.parse(body);

    await prisma.$transaction([
      prisma.storeSettings.update({
        where: { id: "default" },
        data: { adminSessionTimeoutMinutes: timeoutMinutes },
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "ADMIN_SESSION_TIMEOUT_UPDATED",
          entityType: "StoreSettings",
          entityId: "default",
          details: { timeoutMinutes },
        },
      }),
    ]);

    invalidateAdminTimeoutCache();
    return NextResponse.json({ timeoutMinutes }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
