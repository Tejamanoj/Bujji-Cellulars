import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const retentionSchema = z.object({
  paymentScreenshotRetentionDays: z.coerce.number().int().min(30).max(1825),
  repairPhotoRetentionDays: z.coerce.number().int().min(30).max(1825),
  backupRetentionDailyDays: z.coerce.number().int().min(7).max(90).optional(),
  backupRetentionMonthlyMonths: z.coerce.number().int().min(3).max(36).optional(),
});

export async function PATCH(req: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await req.json();
    const parsed = retentionSchema.parse(body);

    await prisma.$transaction([
      prisma.storeSettings.update({
        where: { id: "default" },
        data: parsed,
      }),
      prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "RETENTION_POLICY_UPDATED",
          entityType: "StoreSettings",
          entityId: "default",
          details: parsed,
        },
      }),
    ]);

    return NextResponse.json({ ok: true, retention: parsed }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
