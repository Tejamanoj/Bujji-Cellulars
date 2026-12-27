import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { repairBookingSchema } from "@/lib/validations/schemas";
import { bookRepair, lookupRepairTracking } from "@/lib/data/store-service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  try {
    const session = await getSessionUser();
    if (!session?.userId || session.role !== "CUSTOMER") {
      return NextResponse.json({ error: "Sign in to track your repair." }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("query") || "";
    if (!query.trim()) {
      return NextResponse.json(
        { error: "Enter a repair reference number or phone number." },
        { status: 400 }
      );
    }

    const booking = await lookupRepairTracking(query, session.userId, session.sessionVersion ?? 1);
    if (!booking) {
      return NextResponse.json(
        { error: "No matching repair on this account. For walk-in repairs, contact the store." },
        { status: 404 }
      );
    }

    return NextResponse.json({ booking }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`repair:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many repair requests. Please try again in a minute." },
        { status: 429 }
      );
    }

    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to submit a repair booking." },
        { status: 401 }
      );
    }
    const body = await req.json();
    const parsed = repairBookingSchema.parse(body);

    const booking = await bookRepair(parsed, session.userId);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
