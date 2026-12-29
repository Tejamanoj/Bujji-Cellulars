import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";
import { notifyCustomer } from "@/lib/notifications/customer";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const paymentSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(80),
  amount: z.coerce.number().positive().max(500_000),
  method: z.enum(["CASH", "UPI", "CARD_AT_STORE", "OTHER"]),
  kind: z.enum(["ADVANCE", "BALANCE", "REFUND"]),
  paymentLocation: z.enum(["AT_STORE", "ONLINE"]).optional(),
  upiReference: z.string().trim().max(80).optional().nullable(),
  note: z.string().trim().max(240).optional(),
  markDelivered: z.boolean().optional(),
});

function buildReceiptNumber() {
  return `RR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
}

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
          repairId: p.repairBookingId,
          amount: Number(p.amount.toString()),
          method: p.method,
          kind: p.kind,
          paymentLocation: p.paymentLocation,
          upiReference: p.upiReference,
          proofUrl: p.proofUrl,
          receiptNumber: p.receiptNumber,
          note: p.note,
          recordedByUserId: p.recordedById,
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
      const booking = await tx.repairBooking.findUnique({
        where: { id },
        select: { finalCost: true, estimatedCost: true, paymentStatus: true },
      });
      if (!booking) {
        throw new Error("Repair booking not found.");
      }

      const created = await tx.repairPayment.create({
        data: {
          repairBookingId: id,
          idempotencyKey: parsed.idempotencyKey,
          amount: parsed.amount,
          method: parsed.method,
          kind: parsed.kind,
          paymentLocation: parsed.paymentLocation || "AT_STORE",
          upiReference: parsed.upiReference || null,
          receiptNumber: buildReceiptNumber(),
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
      const refunded = allPayments
        .filter((p) => p.kind === "REFUND")
        .reduce((s, p) => s + Number(p.amount.toString()), 0);

      const netPaid = Math.max(0, advancePaid + balancePaid - refunded);
      const targetAmount = booking.finalCost != null
        ? Number(booking.finalCost.toString())
        : booking.estimatedCost != null
          ? Number(booking.estimatedCost.toString())
          : 0;

      let nextPaymentStatus = booking.paymentStatus || "UNPAID";
      if (parsed.kind === "REFUND" && netPaid <= 0) {
        nextPaymentStatus = "REFUNDED";
      } else if (targetAmount > 0 && netPaid >= targetAmount) {
        nextPaymentStatus = "PAID";
      } else if (netPaid > 0) {
        nextPaymentStatus = "PARTIALLY_PAID";
      }

      const now = new Date();
      await tx.repairBooking.update({
        where: { id },
        data: {
          advancePaid,
          balancePaid,
          paymentStatus: nextPaymentStatus,
          ...(parsed.markDelivered
            ? {
                status: "COMPLETED",
                deliveredAt: now,
                collectedAt: now,
                statusHistory: {
                  create: {
                    status: "COMPLETED",
                    note: "Device collected and payment settled at store",
                    updatedById: staff.userId,
                  },
                },
              }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staff.userId,
          action: `REPAIR_PAYMENT_${parsed.kind}`,
          entityType: "RepairBooking",
          entityId: id,
          details: {
            amount: parsed.amount,
            method: parsed.method,
            paymentLocation: parsed.paymentLocation || "AT_STORE",
            receiptNumber: created.receiptNumber,
          },
        },
      });

      return created;
    });

    if (parsed.markDelivered) {
      notifyCustomer("DEVICE_COLLECTED", id, payment.id);
    } else if (parsed.kind !== "REFUND") {
      notifyCustomer("REPAIR_PAYMENT_VERIFIED", id, payment.id);
    }

    return NextResponse.json(
      {
        payment: {
          id: payment.id,
          repairId: payment.repairBookingId,
          amount: Number(payment.amount.toString()),
          method: payment.method,
          kind: payment.kind,
          paymentLocation: payment.paymentLocation,
          upiReference: payment.upiReference,
          proofUrl: payment.proofUrl,
          receiptNumber: payment.receiptNumber,
          note: payment.note,
          recordedByUserId: payment.recordedById,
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
