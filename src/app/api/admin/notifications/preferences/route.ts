import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { normalizePreferences } from "@/lib/notifications/types";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const prefsSchema = z.object({
  enabled: z.boolean(),
  newOrders: z.boolean(),
  codOrders: z.boolean(),
  repairBookings: z.boolean(),
  paymentVerification: z.boolean(),
  orderCancellations: z.boolean(),
  refundRequests: z.boolean(),
  inventoryAlerts: z.boolean(),
  securityAlerts: z.boolean(),
  soundEnabled: z.boolean(),
  pushEnabled: z.boolean(),
});

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: { notificationPreferences: true },
    });
    return NextResponse.json(
      { preferences: normalizePreferences(dbUser?.notificationPreferences) },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const body = await req.json();
    const parsed = prefsSchema.parse(body);

    await prisma.user.update({
      where: { id: admin.userId },
      data: { notificationPreferences: parsed },
    });

    return NextResponse.json({ preferences: parsed }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
