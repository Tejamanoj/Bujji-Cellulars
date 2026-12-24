import fs from "fs";
import crypto from "crypto";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  FulfillmentType,
} from "@prisma/client";

// Minimal .env loader (no extra dependency required)
if (fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
}

import { prisma } from "../src/lib/db";
import {
  verifyOrderPaymentAdmin,
  releaseExpiredReservations,
} from "../src/lib/data/store-service";

async function main() {
  const cat = await prisma.category.findFirst({ where: { slug: "smartphones" } });
  const brand = await prisma.brand.findFirst();
  const admin = await prisma.user.findFirst({
    where: { role: { name: "ADMIN" } },
  });
  if (!cat || !brand || !admin) {
    throw new Error("Missing seeded category, brand, or admin user.");
  }

  const slug = `tx-verify-${crypto.randomBytes(3).toString("hex")}`;
  const product = await prisma.product.create({
    data: {
      name: "Tx Expiry Test Phone",
      slug,
      model: "TX-01",
      description: "Temporary test product for transaction commit & race test.",
      specifications: {},
      sellingPrice: 10000,
      warrantyInfo: "Test",
      isActive: true,
      categoryId: cat.id,
      brandId: brand.id,
      inventory: {
        create: {
          stockQuantity: 5,
          reservedQuantity: 2,
          lowStockThreshold: 1,
        },
      },
    },
  });

  const orderExpired = await prisma.order.create({
    data: {
      orderNumber: `BC-EXP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      customerName: "Expiry Test",
      customerEmail: "expiry@test.local",
      customerPhone: "+919000000000",
      fulfillmentType: FulfillmentType.STORE_PICKUP,
      status: OrderStatus.PENDING_PAYMENT,
      subtotal: 20000,
      deliveryFee: 0,
      discountAmount: 0,
      totalAmount: 20000,
      stockDeducted: false,
      stockRestored: false,
      createdAt: new Date(Date.now() - 45 * 60_000), // 45m old -> expired
      items: {
        create: [
          {
            productId: product.id,
            productName: product.name,
            quantity: 2,
            unitPrice: 10000,
            totalPrice: 20000,
          },
        ],
      },
      payment: {
        create: {
          method: PaymentMethod.UPI_QR,
          status: PaymentStatus.PENDING_VERIFICATION,
          amount: 20000,
          upiReference: `EXPUTR${Date.now()}`,
        },
      },
    },
  });

  try {
    const results = await Promise.allSettled([
      verifyOrderPaymentAdmin(orderExpired.id, "VERIFY", "", admin.id),
      verifyOrderPaymentAdmin(orderExpired.id, "VERIFY", "", admin.id),
      verifyOrderPaymentAdmin(orderExpired.id, "REJECT", "dup", admin.id),
      releaseExpiredReservations(30, admin.id),
      releaseExpiredReservations(30, admin.id),
    ]);

    const afterOrder = await prisma.order.findUnique({
      where: { id: orderExpired.id },
    });
    const afterInv = await prisma.inventory.findUnique({
      where: { productId: product.id },
    });

    console.log(
      "Race results:",
      results.map((r) =>
        r.status === "rejected"
          ? `ERR:${(r.reason as { status?: number })?.status ?? "x"}`
          : `OK:${JSON.stringify(r.value)}`
      )
    );
    console.log("Persisted order status (expect CANCELLED):", afterOrder?.status);
    console.log("Persisted stockQuantity (expect 5):", afterInv?.stockQuantity);
    console.log(
      "Persisted reservedQuantity (expect 0):",
      afterInv?.reservedQuantity
    );

    if (
      afterOrder?.status !== OrderStatus.CANCELLED ||
      afterInv?.stockQuantity !== 5 ||
      afterInv?.reservedQuantity !== 0
    ) {
      throw new Error("EXPIRED RESERVATION COMMIT / RACE INVARIANT FAILED!");
    }
    console.log(
      "RESULT: PASS — Cancellation & stock release COMMITTED with 0 double-releases!"
    );
  } finally {
    await prisma.auditLog.deleteMany({ where: { entityId: orderExpired.id } });
    await prisma.order.deleteMany({ where: { id: orderExpired.id } });
    await prisma.product.deleteMany({ where: { id: product.id } });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
