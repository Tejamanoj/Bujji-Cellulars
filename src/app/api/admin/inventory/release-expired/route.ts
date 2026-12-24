import { NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { invalidateCatalogCache } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

/**
 * Releases reserved stock for PENDING_PAYMENT orders older than `maxAgeMinutes`
 * (default 30 minutes) inside an atomic transaction.
 */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    let maxAgeMinutes = 30;
    try {
      const body = (await req.json()) as { maxAgeMinutes?: number };
      if (
        typeof body.maxAgeMinutes === "number" &&
        Number.isFinite(body.maxAgeMinutes) &&
        body.maxAgeMinutes >= 5
      ) {
        maxAgeMinutes = Math.floor(body.maxAgeMinutes);
      }
    } catch {
      // Allow empty body with default 30m expiry
    }

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json({
        releasedOrders: 0,
        note: "Local fallback mode active; no PostgreSQL reservations to expire.",
      });
    }

    const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);
    const expiredOrders = await prisma.$transaction(
      async (tx) => {
        const stale = await tx.order.findMany({
          where: {
            status: OrderStatus.PENDING_PAYMENT,
            stockDeducted: false,
            createdAt: { lt: cutoff },
          },
          include: { items: true },
          take: 50,
        });

        for (const order of stale) {
          for (const item of order.items) {
            if (!item.productId) continue;
            await tx.$executeRaw`
              UPDATE "Inventory"
              SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${item.quantity}),
                  "updatedAt" = NOW()
              WHERE "productId" = ${item.productId}
            `;
          }

          await tx.order.update({
            where: { id: order.id },
            data: {
              status: OrderStatus.CANCELLED,
              cancellationReason: `Reservation expired after ${maxAgeMinutes} minutes without payment verification`,
            },
          });

          await tx.auditLog.create({
            data: {
              actorId: admin.userId,
              action: "RESERVATION_EXPIRED_RELEASED",
              entityType: "Order",
              entityId: order.id,
              details: { orderNumber: order.orderNumber, maxAgeMinutes },
            },
          });
        }

        return stale.length;
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (expiredOrders > 0) {
      invalidateCatalogCache();
    }

    return NextResponse.json({ releasedOrders: expiredOrders, maxAgeMinutes });
  } catch (error) {
    return handleApiError(error);
  }
}
