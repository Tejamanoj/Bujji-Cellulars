import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { paymentProofSchema } from "@/lib/validations/schemas";
import { submitOrderPaymentProof } from "@/lib/data/store-service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`payment-proof:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many payment proof submissions. Please wait a minute." },
        { status: 429 }
      );
    }

    const user = await getSessionUser();
    if (!user?.userId || user.role !== "CUSTOMER" || !await prisma.user.findFirst({
      where: { id: user.userId, isActive: true, sessionVersion: user.sessionVersion ?? 1, role: { name: "CUSTOMER" } },
      select: { id: true },
    })) {
      return NextResponse.json({ error: "Please sign in again to submit payment proof." }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();
    const parsed = paymentProofSchema.parse(body);

    const result = await submitOrderPaymentProof(
      id,
      {
        screenshotUrl: parsed.screenshotUrl,
        upiReference: parsed.upiReference || null,
      },
      user.userId
    );
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
