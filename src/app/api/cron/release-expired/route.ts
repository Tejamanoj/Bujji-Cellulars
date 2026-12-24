import { NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { invalidateCatalogCache } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

/**
 * Automatic expired inventory reservation cleanup (triggered by Vercel Cron).
 * Protected by CRON_SECRET bearer token. Uses atomic conditional updateMany so
 * concurrent cron runs cannot double-release stock.
 */
export async function GET(req: Request) {
  try {
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret) {
      const authHeader = req.headers.get("authorization");
      if (authHeader !== `Bearer ${expectedSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json({ releasedOrders: 0, mode: "local" });
    }

    const maxAgeMinutes = 30;
    const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);

    const releasedCount = await prisma.$transaction(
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

        let released = 0;
        for (const order of stale) {
          // Conditional state transition prevents duplicate stock release under concurrent runs
          const transitioned = await tx.order.updateMany({
            where: {
              id: order.id,
              status: OrderStatus.PENDING_PAYMENT,
              stockDeducted: false,
            },
            data: {
              status: OrderStatus.CANCELLED,
              cancellationReason: `Reservation expired after ${maxAgeMinutes} minutes`,
            },
          });
          if (transitioned.count === 0) continue;

          for (const item of order.items) {
            if (!item.productId) continue;
            await tx.$executeRaw`
              UPDATE "Inventory"
              SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${item.quantity}),
                  "updatedAt" = NOW()
              WHERE "productId" = ${item.productId}
            `;
          }
          released += 1;
        }
        return released;
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (releasedCount > 0) {
      invalidateCatalogCache();
    }

    return NextResponse.json(
      { releasedOrders: releasedCount, maxAgeMinutes },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
