import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { verifyOrderPaymentAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = (await req.json()) as { action?: "VERIFY" | "REJECT"; notes?: string };
    const action = body.action === "REJECT" ? "REJECT" : "VERIFY";
    await verifyOrderPaymentAdmin(id, action, body.notes || "", admin.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
