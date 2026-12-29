import { paymentWindowMinutes } from "@/lib/payment-rules";
import { NextResponse } from "next/server";
import { releaseExpiredReservations } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

/**
 * Automatic expired inventory reservation cleanup (triggered by Netlify Scheduled
 * Functions or Vercel Cron during rollback).
 * Fails closed: rejects requests when CRON_SECRET is missing or mismatched.
 */
export async function GET(req: Request) {
  try {
    const expectedSecret = process.env.CRON_SECRET;
    if (!expectedSecret) {
      return NextResponse.json(
        { error: "Cron endpoint disabled: CRON_SECRET is not configured." },
        { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const releasedOrders = await releaseExpiredReservations();
    return NextResponse.json(
      { releasedOrders, maxAgeMinutes: paymentWindowMinutes },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
