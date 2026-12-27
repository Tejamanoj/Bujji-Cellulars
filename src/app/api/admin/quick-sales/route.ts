import { discountProblem } from "@/lib/payment-rules";
import { holdVariant } from "@/lib/data/checkout-guards";
import { catalogFilter } from "@/lib/data/demo-records";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { InventoryTransactionType } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { invalidateCatalogCache } from "@/lib/data/store-service";
import { emitAdminNotification } from "@/lib/notifications/admin-notify";
import { handleApiError, HttpError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const quickSaleSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(80),
  customerName: z.string().trim().max(80).optional().nullable(),
  customerPhone: z.string().trim().max(20).optional().nullable(),
  paymentMethod: z.enum(["CASH", "UPI", "CARD_AT_STORE"]),
  discount: z.coerce.number().min(0).max(500_000).default(0),
  notes: z.string().trim().max(300).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1).optional(),
        quantity: z.coerce.number().int().min(1).max(100),
        unitPrice: z.coerce.number().min(0).max(5_000_000),
      })
    )
    .min(1)
    .max(50),
});

export function formatBillNumber(year: number, suffix: string): string {
  return `BILL-${year}-${suffix.toUpperCase()}`;
}

export async function GET() {
  try {
    await requireStaff();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const sales = await prisma.quickSale.findMany({
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json(
      {
        sales: sales.map((s) => ({
          id: s.id,
          billNumber: s.billNumber,
          customerName: s.customerName,
          customerPhone: s.customerPhone,
          paymentMethod: s.paymentMethod,
          subtotal: Number(s.subtotal.toString()),
          discount: Number(s.discount.toString()),
          totalAmount: Number(s.totalAmount.toString()),
          amountPaid: Number(s.amountPaid.toString()),
          notes: s.notes,
          createdAt: s.createdAt.toISOString(),
          items: s.items.map((i) => ({
            id: i.id,
            productId: i.productId,
            productName: i.productName,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice.toString()),
            totalPrice: Number(i.totalPrice.toString()),
          })),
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
        { error: "Duplicate sale submission prevented.", duplicate: true },
        { status: 409, headers: NO_STORE }
      );
    }
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const staff = await requireStaff();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const parsed = quickSaleSchema.parse(await req.json());
    if (parsed.idempotencyKey) {
      const existing = await prisma.quickSale.findUnique({
        where: { idempotencyKey: parsed.idempotencyKey },
        include: { items: true },
      });
      if (existing) {
        return NextResponse.json(
          {
            error: "This sale was already recorded.",
            billNumber: existing.billNumber,
            duplicate: true,
          },
          { status: 409, headers: NO_STORE }
        );
      }
    }
    const subtotal = parsed.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const issue = discountProblem(subtotal, parsed.discount);
    if (issue) throw new HttpError(issue, 400);
    const totalAmount = (Math.round(subtotal * 100) - Math.round(parsed.discount * 100)) / 100;
    const billNumber = formatBillNumber(
      new Date().getFullYear(),
      crypto.randomBytes(3).toString("hex")
    );

    const created = await prisma.$transaction(async (tx) => {
      const preparedItems: Array<{
        productId: string;
        productName: string;
        quantity: number;
        unitPrice: number;
        purchasePriceSnapshot: number | null;
        totalPrice: number;
      }> = [];

      for (const item of parsed.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, isActive: true, isDemo: false, ...catalogFilter, slug: { not: { startsWith: "demo-" } } },
          select: { id: true, name: true, purchasePrice: true,
            variants: { select: { id: true, name: true, isActive: true } } },
        });
        if (!product) {
          throw new HttpError("Selected product was not found.", 404);
        }

        // Atomic deduction: never drop below 0 or below online reserved quantity
        const updatedRows = await tx.$queryRaw<
          { id: string; stockQuantity: number; lowStockThreshold: number }[]
        >`
          UPDATE "Inventory"
          SET "stockQuantity" = "stockQuantity" - ${item.quantity},
              "updatedAt" = NOW()
          WHERE "productId" = ${item.productId}
            AND ("stockQuantity" - ${item.quantity}) >= 0
            AND ("stockQuantity" - ${item.quantity}) >= "reservedQuantity"
          RETURNING "id", "stockQuantity", "lowStockThreshold"
        `;
        const inv = updatedRows[0];
        if (!inv) {
          throw new HttpError(
            `Not enough available stock for ${product.name}.`,
            409
          );
        }

        const active = product.variants.filter(v => v.isActive);
        const option = item.variantId ?? (active.length === 1 && active[0].name === "Standard" ? active[0].id : undefined);
        await holdVariant(tx, product.id, product.variants, option, item.quantity);
        const selected = active.find(v => v.id === option);
        const availabilityStatus =
          inv.stockQuantity <= 0
            ? "OUT_OF_STOCK"
            : inv.stockQuantity <= inv.lowStockThreshold
            ? "LOW_STOCK"
            : "IN_STOCK";

        await tx.product.update({
          where: { id: item.productId },
          data: { availabilityStatus },
        });

        await tx.inventoryTransaction.create({
          data: {
            inventoryId: inv.id,
            type: InventoryTransactionType.ORDER_CONFIRMATION_DEDUCTION,
            quantity: -item.quantity,
            balanceAfter: inv.stockQuantity,
            reason: `Walk-in Quick Sale ${billNumber}`,
            referenceId: billNumber,
            actorId: staff.userId,
          },
        });

        preparedItems.push({
          productId: product.id,
          productName: selected ? product.name + " · " + selected.name : product.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          purchasePriceSnapshot: product.purchasePrice
            ? Number(product.purchasePrice.toString())
            : null,
          totalPrice: item.unitPrice * item.quantity,
        });
      }

      const sale = await tx.quickSale.create({
        data: {
          billNumber,
          idempotencyKey: parsed.idempotencyKey,
          customerName: parsed.customerName || null,
          customerPhone: parsed.customerPhone || null,
          paymentMethod: parsed.paymentMethod,
          subtotal,
          discount: parsed.discount,
          totalAmount,
          amountPaid: totalAmount,
          notes: parsed.notes || null,
          soldById: staff.userId,
          items: { create: preparedItems },
        },
        include: { items: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: staff.userId,
          action: "QUICK_SALE_COMPLETED",
          entityType: "QuickSale",
          entityId: sale.id,
          details: {
            billNumber,
            totalAmount,
            paymentMethod: parsed.paymentMethod,
            itemCount: preparedItems.length,
          },
        },
      });

      return sale;
    });

    invalidateCatalogCache();
    void emitAdminNotification({
      category: "ORDER",
      title: `Shop Sale ${created.billNumber}`,
      message: `${created.paymentMethod.replace(/_/g, " ")} • ₹${totalAmount.toLocaleString("en-IN")}`,
      genericTitle: "New Shop Sale",
      genericBody: "A walk-in sale was recorded at the shop.",
      referenceId: created.billNumber,
      targetUrl: "/admin/quick-sale",
      dedupeKey: `quicksale:${created.id}`,
    });

    return NextResponse.json(
      {
        sale: {
          id: created.id,
          billNumber: created.billNumber,
          customerName: created.customerName,
          customerPhone: created.customerPhone,
          paymentMethod: created.paymentMethod,
          subtotal: Number(created.subtotal.toString()),
          discount: Number(created.discount.toString()),
          totalAmount: Number(created.totalAmount.toString()),
          amountPaid: Number(created.amountPaid.toString()),
          notes: created.notes,
          createdAt: created.createdAt.toISOString(),
          items: created.items.map((i) => ({
            id: i.id,
            productId: i.productId,
            productName: i.productName,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice.toString()),
            totalPrice: Number(i.totalPrice.toString()),
          })),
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
        { error: "Duplicate sale submission prevented.", duplicate: true },
        { status: 409, headers: NO_STORE }
      );
    }
    return handleApiError(error);
  }
}
