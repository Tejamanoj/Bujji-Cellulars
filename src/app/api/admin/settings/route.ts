import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  getStoreSettings,
  invalidateCatalogCache,
} from "@/lib/data/store-service";
import { mutateLocalStore } from "@/lib/data/local-store";
import { handleApiError } from "@/lib/api-helpers";

const settingsSchema = z.object({
  storeName: z.string().trim().min(2).max(80),
  upiId: z.string().trim().min(5).max(80),
  upiDisplayName: z.string().trim().min(2).max(80),
  freeDeliveryAbove: z.coerce.number().min(0).max(1_000_000),
  standardDeliveryFee: z.coerce.number().min(0).max(10_000),
  storeAddress: z.string().trim().min(5).max(240),
  storePhone: z.string().trim().min(8).max(24),
  storeEmail: z.string().trim().email(),
});

export async function GET() {
  try {
    await requireAdmin();
    const settings = await getStoreSettings();
    return NextResponse.json(
      { settings },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = settingsSchema.parse(body);

    if (await isDatabaseAvailable()) {
      await prisma.$transaction([
        prisma.storeSettings.upsert({
          where: { id: "default" },
          update: parsed,
          create: { id: "default", ...parsed },
        }),
        prisma.auditLog.create({
          data: {
            actorId: admin.userId,
            action: "STORE_SETTINGS_UPDATED",
            entityType: "StoreSettings",
            entityId: "default",
            details: { storeName: parsed.storeName, upiId: parsed.upiId },
          },
        }),
      ]);
      invalidateCatalogCache();
      revalidateTag("store-settings", "max");
      revalidatePath("/", "layout");
      return NextResponse.json(
        { settings: parsed },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    await mutateLocalStore((db) => {
      db.settings = { ...parsed };
    });
    invalidateCatalogCache();
    revalidateTag("store-settings", "max");
    revalidatePath("/", "layout");
    return NextResponse.json(
      { settings: parsed },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
