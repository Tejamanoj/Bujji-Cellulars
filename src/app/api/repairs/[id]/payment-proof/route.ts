import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { submitCustomerRepairPaymentProof } from "@/lib/data/store-service";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const proofSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("PAY_AT_STORE"),
  }),
  z.object({
    mode: z.literal("ONLINE_UPI"),
    screenshotUrl: z
      .string()
      .trim()
      .min(10)
      .max(500)
      .refine((v) => v.startsWith("/api/uploads/asset/"), {
        message: "Payment screenshot must be uploaded via secure storage.",
      }),
    upiReference: z.string().trim().max(64).optional(),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: NO_STORE }
      );
    }

    const { id } = await context.params;
    const parsed = proofSchema.parse(await req.json());
    const repair = await submitCustomerRepairPaymentProof(
      session.userId,
      id,
      parsed
    );

    return NextResponse.json({ repair }, { status: 200, headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
