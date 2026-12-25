import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { adminPaymentActionSchema } from "@/lib/validations/schemas";
import { verifyOrderPaymentAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = adminPaymentActionSchema.parse(body);
    await verifyOrderPaymentAdmin(
      id,
      parsed.action,
      parsed.rejectionReason || parsed.refundReason || parsed.notes || "",
      admin.userId,
      {
        rejectionReason: parsed.rejectionReason,
        refundReason: parsed.refundReason,
        refundAmount: parsed.refundAmount,
        refundReference: parsed.refundReference,
      }
    );
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
