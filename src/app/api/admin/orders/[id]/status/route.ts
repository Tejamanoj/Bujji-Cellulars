import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateOrderStatusAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";
import type { OrderStatus } from "@/types/domain";

const VALID_STATUSES = new Set<OrderStatus>([
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "READY_FOR_PICKUP",
  "DELIVERED",
  "CANCELLATION_REQUESTED",
  "CANCELLED",
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = (await req.json()) as { status?: OrderStatus };
    if (!body.status || !VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
    }
    await updateOrderStatusAdmin(id, body.status, admin.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
