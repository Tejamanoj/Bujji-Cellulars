import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateCustomizationAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";
import type { CustomizationStatus } from "@/types/domain";

const VALID_STATUSES = new Set<CustomizationStatus>([
  "PENDING",
  "APPROVED",
  "IN_PRODUCTION",
  "READY_FOR_DISPATCH",
  "DELIVERED",
  "CANCELLED",
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = (await req.json()) as { status?: CustomizationStatus };
    if (!body.status || !VALID_STATUSES.has(body.status)) {
      return NextResponse.json(
        { error: "Invalid customization status." },
        { status: 400 }
      );
    }
    await updateCustomizationAdmin(id, body.status, admin.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
