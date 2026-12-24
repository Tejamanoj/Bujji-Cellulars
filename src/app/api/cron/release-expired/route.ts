import { NextResponse } from "next/server";
import { releaseExpiredReservations } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

/**
 * Automatic expired inventory reservation cleanup (triggered by Vercel Cron).
 * Protected by CRON_SECRET bearer token. Uses atomic conditional updateMany so
 * concurrent cron runs cannot double-release stock.
 */
export async function GET(req: Request) {
  try {
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret) {
      const authHeader = req.headers.get("authorization");
      if (authHeader !== `Bearer ${expectedSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const releasedOrders = await releaseExpiredReservations(30);
    return NextResponse.json(
      { releasedOrders, maxAgeMinutes: 30 },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
