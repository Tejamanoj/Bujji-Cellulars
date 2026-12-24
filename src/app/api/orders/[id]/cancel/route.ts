import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requestOrderCancellation } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = (await req.json()) as { reason?: string };
    const reason = body.reason?.trim() || "Customer requested cancellation";
    const order = await requestOrderCancellation(id, user.userId, reason);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
