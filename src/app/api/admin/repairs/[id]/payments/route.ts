import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const paymentSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(80),
  amount: z.coerce.number().positive().max(500_000),
  method: z.enum(["CASH", "UPI", "CARD_AT_STORE"]),
  kind: z.enum(["ADVANCE", "BALANCE", "REFUND"]),
  note: z.string().trim().max(240).optional(),
  markDelivered: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff();
    const { id } = await context.params;
    const payments = await prisma.repairPayment.findMany({
      where: { repairBookingId: id },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(
      {
        payments: payments.map((p) => ({
          id: p.id,
          amount: Number(p.amount.toString()),
          method: p.method,
          kind: p.kind,
          note: p.note,
          createdAt: p.createdAt.toISOString(),
        })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Duplicate repair payment prevented.", duplicate: true },
        { status: 409, headers: NO_STORE }
      );
    }
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaff();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const { id } = await context.params;
    const parsed = paymentSchema.parse(await req.json());
    if (parsed.idempotencyKey) {
      const existing = await prisma.repairPayment.findUnique({
        where: { idempotencyKey: parsed.idempotencyKey },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(
          { error: "This repair payment was already recorded.", duplicate: true },
          { status: 409, headers: NO_STORE }
        );
      }
    }

    const payment = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "RepairBooking" WHERE "id" = ${id} FOR UPDATE`;
      const created = await tx.repairPayment.create({
        data: {
          repairBookingId: id,
          idempotencyKey: parsed.idempotencyKey,
          amount: parsed.amount,
          method: parsed.method,
          kind: parsed.kind,
          note: parsed.note || null,
          recordedById: staff.userId,
        },
      });

      const allPayments = await tx.repairPayment.findMany({
        where: { repairBookingId: id },
        select: { amount: true, kind: true },
      });
      const advancePaid = allPayments
        .filter((p) => p.kind === "ADVANCE")
        .reduce((s, p) => s + Number(p.amount.toString()), 0);
      const balancePaid = allPayments
        .filter((p) => p.kind === "BALANCE")
        .reduce((s, p) => s + Number(p.amount.toString()), 0);

      await tx.repairBooking.update({
        where: { id },
        data: {
          advancePaid,
          balancePaid,
          ...(parsed.markDelivered
            ? { status: "COMPLETED", deliveredAt: new Date() }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staff.userId,
          action: `REPAIR_PAYMENT_${parsed.kind}`,
          entityType: "RepairBooking",
          entityId: id,
          details: { amount: parsed.amount, method: parsed.method },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        payment: {
          id: payment.id,
          amount: Number(payment.amount.toString()),
          method: payment.method,
          kind: payment.kind,
          note: payment.note,
          createdAt: payment.createdAt.toISOString(),
        },
      },
      { status: 201, headers: NO_STORE }
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Duplicate repair payment prevented.", duplicate: true },
        { status: 409, headers: NO_STORE }
      );
    }
    return handleApiError(error);
  }
}
