import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { repairBookingSchema } from "@/lib/validations/schemas";
import { bookRepair, lookupRepairTracking } from "@/lib/data/store-service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("query") || "";
    if (!query.trim()) {
      return NextResponse.json(
        { error: "Enter a repair reference number or phone number." },
        { status: 400 }
      );
    }

    const booking = await lookupRepairTracking(query);
    if (!booking) {
      return NextResponse.json(
        { error: "No repair booking matched that reference or mobile number." },
        { status: 404 }
      );
    }

    return NextResponse.json({ booking });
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
