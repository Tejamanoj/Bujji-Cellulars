import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { getStorageMonitoringSnapshot } from "@/lib/monitoring/storage-monitor";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  try {
    await requireSuperAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const [usage, settings] = await Promise.all([
      getStorageMonitoringSnapshot(),
      prisma.storeSettings.findUnique({
        where: { id: "default" },
        select: {
          paymentScreenshotRetentionDays: true,
          repairPhotoRetentionDays: true,
          backupRetentionDailyDays: true,
          backupRetentionMonthlyMonths: true,
        },
      }),
    ]);

    const paymentDays = settings?.paymentScreenshotRetentionDays ?? 180;
    const repairDays = settings?.repairPhotoRetentionDays ?? 180;
    const paymentCutoff = new Date(Date.now() - paymentDays * 86_400_000);
    const repairCutoff = new Date(Date.now() - repairDays * 86_400_000);

    const [oldPaymentAssets, oldRepairAssets] = await Promise.all([
      prisma.uploadedAsset.count({
        where: { folder: "payments", isPrivate: true, createdAt: { lt: paymentCutoff } },
      }),
      prisma.uploadedAsset.count({
        where: { folder: "repairs", isPrivate: true, createdAt: { lt: repairCutoff } },
      }),
    ]);

    return NextResponse.json(
      {
        usage,
        retention: {
          paymentScreenshotRetentionDays: paymentDays,
          repairPhotoRetentionDays: repairDays,
          backupRetentionDailyDays: settings?.backupRetentionDailyDays ?? 30,
          backupRetentionMonthlyMonths: settings?.backupRetentionMonthlyMonths ?? 12,
          eligiblePaymentScreenshots: oldPaymentAssets,
          eligibleRepairPhotos: oldRepairAssets,
        },
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
