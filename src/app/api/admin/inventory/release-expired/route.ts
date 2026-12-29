import { paymentWindowMinutes } from "@/lib/payment-rules";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable } from "@/lib/db";
import { releaseExpiredReservations } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

/**
 * Manual admin trigger to release reserved stock for PENDING_PAYMENT orders
 * older than `maxAgeMinutes` (default is the checkout window).
 */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    let maxAgeMinutes = paymentWindowMinutes;
    try {
      const body = (await req.json()) as { maxAgeMinutes?: number };
      if (
        typeof body.maxAgeMinutes === "number" &&
        Number.isFinite(body.maxAgeMinutes) &&
        body.maxAgeMinutes >= paymentWindowMinutes
      ) {
        maxAgeMinutes = Math.floor(body.maxAgeMinutes);
      }
    } catch {
      // Allow empty body with default expiry
    }

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json({
        releasedOrders: 0,
        note: "Local fallback mode active; no PostgreSQL reservations to expire.",
      });
    }

    const releasedOrders = await releaseExpiredReservations(
      maxAgeMinutes,
      admin.userId
    );
    return NextResponse.json(
      { releasedOrders, maxAgeMinutes },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
