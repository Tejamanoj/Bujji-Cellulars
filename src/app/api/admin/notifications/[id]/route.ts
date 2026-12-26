import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function PATCH(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    await prisma.adminNotificationRead.upsert({
      where: {
        notificationId_userId: {
          notificationId: id,
          userId: admin.userId,
        },
      },
      update: { readAt: new Date() },
      create: {
        notificationId: id,
        userId: admin.userId,
      },
    });

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
