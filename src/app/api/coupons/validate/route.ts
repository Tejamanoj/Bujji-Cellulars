import { NextResponse } from "next/server";
import { getCouponByCode } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { code?: string; subtotal?: number };
    const code = body.code?.trim().toUpperCase() || "";
    const subtotal = Number(body.subtotal || 0);

    const coupon = await getCouponByCode(code);
    if (!coupon) {
      return NextResponse.json(
        { error: "Coupon code is invalid or expired." },
        { status: 404 }
      );
    }

    if (subtotal < coupon.minOrderValue) {
      return NextResponse.json(
        {
          error: `Minimum order value of ₹${coupon.minOrderValue.toLocaleString("en-IN")} required for ${coupon.code}.`,
        },
        { status: 400 }
      );
    }

    let discount = coupon.discountValue;
    if (coupon.discountType === "PERCENT") {
      const raw = Math.round((subtotal * coupon.discountValue) / 100);
      discount = coupon.maxDiscount ? Math.min(raw, coupon.maxDiscount) : raw;
    }
    discount = Math.min(discount, subtotal);

    return NextResponse.json({
      coupon,
      discount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
