import { NextResponse } from "next/server";

// Give previously loaded storefronts a clear response until they refresh.
export function POST() {
  return NextResponse.json(
    { error: "Coupons are no longer available. Refresh your cart to review the total." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
