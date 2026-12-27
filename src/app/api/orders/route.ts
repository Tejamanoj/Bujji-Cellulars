import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { checkoutOrderSchema } from "@/lib/validations/schemas";
import {
  getCheckoutSettings,
  placeOrderTransaction,
} from "@/lib/data/store-service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  try {
    const settings = await getCheckoutSettings();
    return NextResponse.json({ settings }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`order:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many checkout requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to place an order." },
        { status: 401 }
      );
    }
    const body = await req.json();
    const parsed = checkoutOrderSchema.parse(body);

    if (parsed.fulfillmentType === "HOME_DELIVERY" && !parsed.shippingAddress) {
      return NextResponse.json(
        { error: "Delivery address is required for home delivery." },
        { status: 400 }
      );
    }

    const order = await placeOrderTransaction(parsed, session.userId);
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
