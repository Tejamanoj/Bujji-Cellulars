import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  isCategoryEnabled,
  normalizePreferences,
  type AdminNotificationCategory,
} from "@/lib/notifications/types";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || "";
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "40")));

    const [dbUser, rows] = await Promise.all([
      prisma.user.findUnique({
        where: { id: admin.userId },
        select: { notificationPreferences: true },
      }),
      prisma.adminNotification.findMany({
        where: category && category !== "ALL" ? { category } : undefined,
        include: {
          reads: {
            where: { userId: admin.userId },
            select: { isDismissed: true, readAt: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
    ]);

    const prefs = normalizePreferences(dbUser?.notificationPreferences);
    const notifications = rows
      .filter((n) => !n.reads[0]?.isDismissed)
      .map((n) => ({
        id: n.id,
        category: n.category as AdminNotificationCategory,
        title: n.title,
        message: n.message,
        referenceId: n.referenceId,
        targetUrl: n.targetUrl,
        isRead: Boolean(n.reads[0]),
        createdAt: n.createdAt.toISOString(),
      }));

    const unreadCount = notifications.filter(
      (n) => !n.isRead && isCategoryEnabled(prefs, n.category)
    ).length;

    return NextResponse.json(
      { notifications, unreadCount, preferences: prefs },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const recent = await prisma.adminNotification.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    await prisma.$transaction(
      recent.map((n) =>
        prisma.adminNotificationRead.upsert({
          where: {
            notificationId_userId: {
              notificationId: n.id,
              userId: admin.userId,
            },
          },
          update: { isDismissed: true },
          create: {
            notificationId: n.id,
            userId: admin.userId,
            isDismissed: true,
          },
        })
      )
    );

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
