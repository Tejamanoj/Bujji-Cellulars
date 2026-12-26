import { NextResponse } from "next/server";
import { z } from "zod";
import { RepairCategory, RepairStatus } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const walkInRepairSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().min(8).max(20),
  mobileBrand: z.string().trim().min(1).max(60),
  deviceModel: z.string().trim().min(1).max(80),
  repairCategory: z.enum([
    "DISPLAY_REPLACEMENT",
    "BATTERY_REPLACEMENT",
    "CHARGING_PORT_REPAIR",
    "SPEAKER_PROBLEMS",
    "CAMERA_PROBLEMS",
    "SOFTWARE_ISSUES",
    "WATER_DAMAGE",
    "OTHER_ISSUES",
  ]),
  issueDescription: z.string().trim().min(3).max(500),
  estimatedCost: z.coerce.number().min(0).max(500_000).optional(),
  idempotencyKey: z.string().trim().min(6).max(80),
  advanceAmount: z.coerce.number().min(0).max(500_000).optional().default(0),
  advanceMethod: z.enum(["CASH", "UPI", "CARD_AT_STORE"]).default("CASH"),
});

export async function POST(req: Request) {
  try {
    const staff = await requireStaff();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const parsed = walkInRepairSchema.parse(await req.json());
    const referenceNumber = `REP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const created = await prisma.$transaction(async (tx) => {
      const repair = await tx.repairBooking.create({
        data: {
          referenceNumber,
          customerName: parsed.customerName,
          customerPhone: parsed.customerPhone,
          mobileBrand: parsed.mobileBrand,
          deviceModel: parsed.deviceModel,
          repairCategory: parsed.repairCategory as RepairCategory,
          issueDescription: parsed.issueDescription,
          preferredDate: new Date(),
          status: RepairStatus.DEVICE_RECEIVED,
          source: "WALK_IN",
          estimatedCost: parsed.estimatedCost ?? null,
          advancePaid: parsed.advanceAmount || 0,
          statusHistory: {
            create: {
              status: RepairStatus.DEVICE_RECEIVED,
              note: "Walk-in repair registered at shop",
              updatedById: staff.userId,
            },
          },
          ...(parsed.advanceAmount > 0
            ? {
                payments: {
                  create: {
                    idempotencyKey: parsed.idempotencyKey,
                    amount: parsed.advanceAmount,
                    method: parsed.advanceMethod,
                    kind: "ADVANCE",
                    note: "Initial advance at walk-in check-in",
                    recordedById: staff.userId,
                  },
                },
              }
            : {}),
        },
        include: { payments: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: staff.userId,
          action: "WALK_IN_REPAIR_CREATED",
          entityType: "RepairBooking",
          entityId: repair.id,
          details: { referenceNumber, advanceAmount: parsed.advanceAmount },
        },
      });

      return repair;
    });

    return NextResponse.json(
      {
        repair: {
          id: created.id,
          referenceNumber: created.referenceNumber,
          customerName: created.customerName,
          customerPhone: created.customerPhone,
          mobileBrand: created.mobileBrand,
          deviceModel: created.deviceModel,
          estimatedCost: created.estimatedCost
            ? Number(created.estimatedCost.toString())
            : null,
          advancePaid: Number(created.advancePaid.toString()),
          balancePaid: Number(created.balancePaid.toString()),
        },
      },
      { status: 201, headers: NO_STORE }
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Check existing repairs before retrying." }, { status: 409, headers: NO_STORE });
    }
    return handleApiError(error);
  }
}
