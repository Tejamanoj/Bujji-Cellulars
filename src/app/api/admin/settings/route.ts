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
import { verifyTotpToken } from "@/lib/security/totp";
import { validateOfficialSocialUrl } from "@/lib/validations/schemas";
import { handleApiError } from "@/lib/api-helpers";

const settingsSchema = z.object({
  storeName: z.string().trim().min(2).max(80),
  upiId: z.string().trim().min(5).max(80),
  upiDisplayName: z.string().trim().min(2).max(80),
  upiEnabled: z.boolean().optional().default(true),
  codEnabled: z.boolean().optional().default(true),
  paymentInstructions: z.string().trim().max(500).optional().nullable(),
  maxCodAmount: z.coerce.number().min(0).max(500_000).optional().default(25000),
  codFee: z.coerce.number().min(0).max(5_000).optional().default(0),
  codEligibleLocations: z.string().trim().max(1000).optional().nullable(),
  instagramUrl: z.string().trim().max(300).optional().nullable(),
  instagramEnabled: z.boolean().optional().default(false),
  facebookUrl: z.string().trim().max(300).optional().nullable(),
  facebookEnabled: z.boolean().optional().default(false),
  youtubeUrl: z.string().trim().max(300).optional().nullable(),
  youtubeEnabled: z.boolean().optional().default(false),
  freeDeliveryAbove: z.coerce.number().min(0).max(1_000_000),
  standardDeliveryFee: z.coerce.number().min(0).max(10_000),
  storeAddress: z.string().trim().min(5).max(240),
  storePhone: z.string().trim().min(8).max(24),
  storeEmail: z.string().trim().email(),
  mfaCode: z.string().trim().max(12).optional(),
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

    const validatedInstagram = validateOfficialSocialUrl(
      parsed.instagramUrl,
      "instagram"
    );
    const validatedFacebook = validateOfficialSocialUrl(
      parsed.facebookUrl,
      "facebook"
    );
    const validatedYoutube = validateOfficialSocialUrl(
      parsed.youtubeUrl,
      "youtube"
    );

    const dataToSave = {
      storeName: parsed.storeName,
      upiId: parsed.upiId,
      upiDisplayName: parsed.upiDisplayName,
      upiEnabled: parsed.upiEnabled,
      codEnabled: parsed.codEnabled,
      paymentInstructions: parsed.paymentInstructions || null,
      maxCodAmount: parsed.maxCodAmount,
      codFee: parsed.codFee,
      codEligibleLocations: parsed.codEligibleLocations || null,
      instagramUrl: validatedInstagram,
      instagramEnabled: Boolean(parsed.instagramEnabled && validatedInstagram),
      facebookUrl: validatedFacebook,
      facebookEnabled: Boolean(parsed.facebookEnabled && validatedFacebook),
      youtubeUrl: validatedYoutube,
      youtubeEnabled: Boolean(parsed.youtubeEnabled && validatedYoutube),
      freeDeliveryAbove: parsed.freeDeliveryAbove,
      standardDeliveryFee: parsed.standardDeliveryFee,
      storeAddress: parsed.storeAddress,
      storePhone: parsed.storePhone,
      storeEmail: parsed.storeEmail,
    };

    if (await isDatabaseAvailable()) {
      const existing = await prisma.storeSettings.findUnique({
        where: { id: "default" },
        select: { upiId: true, upiDisplayName: true },
      });

      const recipientChanged =
        !existing ||
        existing.upiId !== dataToSave.upiId ||
        existing.upiDisplayName !== dataToSave.upiDisplayName;

      // Require fresh TOTP MFA verification before modifying merchant UPI recipient details
      if (recipientChanged) {
        const dbAdmin = await prisma.user.findUnique({
          where: { id: admin.userId },
          select: { mfaEnabled: true, mfaSecret: true },
        });
        if (!dbAdmin?.mfaEnabled || !dbAdmin.mfaSecret) {
          return NextResponse.json(
            {
              error:
                "Enable TOTP MFA in Admin Settings before changing the shop UPI ID or recipient name.",
            },
            { status: 403 }
          );
        }
        if (!parsed.mfaCode || !verifyTotpToken(dbAdmin.mfaSecret, parsed.mfaCode)) {
          return NextResponse.json(
            {
              error:
                "Enter a valid 6-digit authenticator code to modify shop UPI details.",
              mfaRequired: true,
            },
            { status: 401 }
          );
        }
      }

      await prisma.$transaction([
        prisma.storeSettings.upsert({
          where: { id: "default" },
          update: dataToSave,
          create: { id: "default", ...dataToSave },
        }),
        prisma.auditLog.create({
          data: {
            actorId: admin.userId,
            action: recipientChanged
              ? "PAYMENT_RECIPIENT_SETTINGS_UPDATED_MFA"
              : "STORE_SETTINGS_UPDATED",
            entityType: "StoreSettings",
            entityId: "default",
            details: {
              storeName: dataToSave.storeName,
              upiEnabled: dataToSave.upiEnabled,
              codEnabled: dataToSave.codEnabled,
              recipientChanged,
            },
          },
        }),
      ]);

      invalidateCatalogCache();
      revalidateTag("store-settings", "max");
      revalidatePath("/", "layout");
      return NextResponse.json(
        { settings: dataToSave },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    await mutateLocalStore((db) => {
      db.settings = { ...dataToSave };
    });
    invalidateCatalogCache();
    revalidateTag("store-settings", "max");
    revalidatePath("/", "layout");
    return NextResponse.json(
      { settings: dataToSave },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
