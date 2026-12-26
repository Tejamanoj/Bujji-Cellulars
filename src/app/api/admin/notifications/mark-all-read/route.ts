import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const unread = await prisma.adminNotification.findMany({
      where: {
        reads: {
          none: { userId: admin.userId },
        },
      },
      select: { id: true },
      take: 200,
    });

    if (unread.length > 0) {
      await prisma.adminNotificationRead.createMany({
        data: unread.map((n) => ({
          notificationId: n.id,
          userId: admin.userId,
        })),
        skipDuplicates: true,
      });
    }

    return NextResponse.json({ ok: true, marked: unread.length }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
