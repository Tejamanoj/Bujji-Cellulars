import { phoneConflict, phoneFormatError } from "@/lib/registration-phone";
import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { registerSchema } from "@/lib/validations/schemas";
import { registerCustomer } from "@/lib/data/store-service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = registerSchema.parse(body);
    const user = await registerCustomer(parsed);

    await setSessionCookie(user);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === phoneConflict || error.message === phoneFormatError)) {
      return NextResponse.json({ field: "phone", error: error.message },
        { status: error.message === phoneConflict ? 409 : 400 });
    }
    return handleApiError(error);
  }
}
