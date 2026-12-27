import fs from "fs";
import crypto from "crypto";
import {
  FulfillmentType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@prisma/client";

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
  adjustInventoryAdmin,
  placeOrderTransaction,
  releaseExpiredReservations,
  updateOrderStatusAdmin,
  verifyOrderPaymentAdmin,
} from "../src/lib/data/store-service";

async function createTempProduct(stock: number, reserved = 0) {
  const cat = await prisma.category.findFirst({ where: { slug: "smartphones" } });
  const brand = await prisma.brand.findFirst();
  if (!cat || !brand) throw new Error("Missing seeded category/brand.");
  return prisma.product.create({
    data: {
      name: `Matrix Test ${crypto.randomBytes(3).toString("hex")}`,
      slug: `matrix-${crypto.randomBytes(4).toString("hex")}`,
      model: "MTX-1",
      description: "Temporary concurrency test product.",
      specifications: {},
      sellingPrice: 1000,
      warrantyInfo: "Test",
      isActive: true,
      categoryId: cat.id,
      brandId: brand.id,
      inventory: {
        create: {
          stockQuantity: stock,
          reservedQuantity: reserved,
          lowStockThreshold: 1,
        },
      },
    },
  });
}

async function createTempOrder(
  productId: string,
  productName: string,
  qty: number,
  ageMinutes = 0,
  status: OrderStatus = OrderStatus.PENDING_PAYMENT,
  stockDeducted = false
) {
  return prisma.order.create({
    data: {
      orderNumber: `BC-MTX-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      customerName: "Matrix Tester",
      customerEmail: "matrix@test.local",
      customerPhone: "+919000000000",
      fulfillmentType: FulfillmentType.STORE_PICKUP,
      status,
      subtotal: 1000 * qty,
      deliveryFee: 0,
      discountAmount: 0,
      totalAmount: 1000 * qty,
      stockDeducted,
      stockRestored: false,
      createdAt: new Date(Date.now() - ageMinutes * 60_000),
      items: {
        create: [
          { productId, productName, quantity: qty, unitPrice: 1000, totalPrice: 1000 * qty },
        ],
      },
      payment: {
        create: {
          method: PaymentMethod.UPI_QR,
          status:
            status === OrderStatus.CONFIRMED
              ? PaymentStatus.VERIFIED
              : PaymentStatus.PENDING_VERIFICATION,
          amount: 1000 * qty,
          upiReference: `MTXUTR${Date.now()}${crypto.randomBytes(3).toString("hex")}`,
        },
      },
    },
  });
}

async function cleanup(productIds: string[], orderIds: string[]) {
  if (orderIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  if (productIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: productIds } } });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
}

async function createCheckoutCustomer() {
  return prisma.user.create({
    data: {
      name: "Checkout Test",
      email: "checkout-" + crypto.randomUUID() + "@example.invalid",
      passwordHash: "disabled-test-account",
      role: { connect: { name: "CUSTOMER" } },
    },
    select: { id: true },
  });
}

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!["localhost", "127.0.0.1", "[::1]", "ep-lucky-smoke-bs1z3o4v-pooler.c-7.ap-southeast-1.aws.neon.tech"].includes(host)) {
    throw new Error("Use the staging or local test database only.");
  }
  const admin = await prisma.user.findFirst({ where: { role: { name: { in: ["ADMIN", "SUPER_ADMIN"] } } } });
  if (!admin) throw new Error("Missing admin user.");

  // Test 1: Multiple admins verifying the same valid payment simultaneously
  {
    const p = await createTempProduct(5, 2);
    const o = await createTempOrder(p.id, p.name, 2);
    try {
      const res = await Promise.allSettled([
        verifyOrderPaymentAdmin(o.id, "VERIFY", "", admin.id),
        verifyOrderPaymentAdmin(o.id, "VERIFY", "", admin.id),
        verifyOrderPaymentAdmin(o.id, "VERIFY", "", admin.id),
      ]);
      const inv = await prisma.inventory.findUnique({ where: { productId: p.id } });
      const txCount = await prisma.inventoryTransaction.count({
        where: { referenceId: o.id },
      });
      console.log(
        `[T1 Double-Verify] ok=${res.filter((r) => r.status === "fulfilled").length} rej=${res.filter((r) => r.status === "rejected").length} stock=${inv?.stockQuantity} reserved=${inv?.reservedQuantity} txCount=${txCount}`
      );
      if (inv?.stockQuantity !== 3 || inv?.reservedQuantity !== 0 || txCount !== 1) {
        throw new Error("T1 failed: duplicate deduction!");
      }
    } finally {
      await cleanup([p.id], [o.id]);
    }
  }

  // Test 2: Admin trying to bypass payment verification (PENDING_PAYMENT -> SHIPPED)
  {
    const p = await createTempProduct(5, 1);
    const o = await createTempOrder(p.id, p.name, 1);
    try {
      let blocked = false;
      try {
        await updateOrderStatusAdmin(o.id, "SHIPPED", admin.id);
      } catch (e) {
        blocked = (e as { status?: number })?.status === 409;
      }
      console.log(`[T2 Bypass-Payment Guard] blocked=${blocked}`);
      if (!blocked) throw new Error("T2 failed: unpaid order was shipped!");
    } finally {
      await cleanup([p.id], [o.id]);
    }
  }

  // Test 3: Manual stock adjustment below reservedQuantity must be rejected
  {
    const p = await createTempProduct(5, 3);
    try {
      let blocked = false;
      try {
        await adjustInventoryAdmin({ productId: p.id, delta: -4, reason: "Too low" }, admin.id);
      } catch (e) {
        blocked = (e as { status?: number })?.status === 409;
      }
      const inv = await prisma.inventory.findUnique({ where: { productId: p.id } });
      console.log(
        `[T3 Manual Adjust Below Reserved] blocked=${blocked} stock=${inv?.stockQuantity} reserved=${inv?.reservedQuantity}`
      );
      if (!blocked || inv?.stockQuantity !== 5) {
        throw new Error("T3 failed: stock dropped below reserved!");
      }
    } finally {
      await cleanup([p.id], []);
    }
  }

  // Test 4: Concurrent cancel + restore on confirmed order (no double restoration)
  {
    const p = await createTempProduct(4, 0);
    const o = await createTempOrder(p.id, p.name, 2, 0, OrderStatus.CONFIRMED, true);
    try {
      await Promise.allSettled([
        updateOrderStatusAdmin(o.id, "CANCELLED", admin.id),
        updateOrderStatusAdmin(o.id, "CANCELLED", admin.id),
        updateOrderStatusAdmin(o.id, "CANCELLED", admin.id),
      ]);
      const inv = await prisma.inventory.findUnique({ where: { productId: p.id } });
      const txCount = await prisma.inventoryTransaction.count({
        where: { referenceId: o.id, type: "CANCELLATION_RESTORATION" },
      });
      console.log(
        `[T4 Triple-Cancel Confirmed] stock=${inv?.stockQuantity} (expect 6) restoreTxCount=${txCount} (expect 1)`
      );
      if (inv?.stockQuantity !== 6 || txCount !== 1) {
        throw new Error("T4 failed: duplicate restoration!");
      }
    } finally {
      await cleanup([p.id], [o.id]);
    }
  }

  // Test 5: Manual adjust + checkout race
  {
    const p = await createTempProduct(3, 0);
    const orderIds: string[] = [];
    let buyer: { id: string } | undefined;
    try {
      buyer = await createCheckoutCustomer();
      const buyerId = buyer.id;
      const results = await Promise.allSettled([
        placeOrderTransaction({
          checkoutKey: crypto.randomUUID(),
          expectedTotal: 2 * Number(p.sellingPrice),
          customerName: "Racer",
          customerEmail: "racer@test.local",
          customerPhone: "+919000000001",
          fulfillmentType: "STORE_PICKUP",
          upiReference: `RACEUTR${Date.now()}`,
          items: [{ productId: p.id, quantity: 2 }],
        }, buyerId),
        adjustInventoryAdmin({ productId: p.id, delta: -2, reason: "Race adjust" }, admin.id),
      ]);
      for (const r of results) {
        if (r.status === "fulfilled" && "id" in r.value) {
          orderIds.push(r.value.id);
        }
      }
      const inv = await prisma.inventory.findUnique({ where: { productId: p.id } });
      const valid =
        inv &&
        inv.stockQuantity >= 0 &&
        inv.reservedQuantity >= 0 &&
        inv.reservedQuantity <= inv.stockQuantity;
      console.log(
        `[T5 Checkout vs Manual Adjust] stock=${inv?.stockQuantity} reserved=${inv?.reservedQuantity} invariantOk=${Boolean(valid)}`
      );
      if (results.filter(r => r.status === "fulfilled").length !== 1) throw new Error("T5 expected exactly one successful operation");
      if (!valid) throw new Error("T5 failed: inventory invariant violated!");
    } finally {
      await cleanup([p.id], orderIds);
      if (buyer) await prisma.user.delete({ where: { id: buyer.id } });
    }
  }

  // Test 6: Cleanup idempotency on expired order
  {
    const p = await createTempProduct(5, 2);
    const o = await createTempOrder(p.id, p.name, 2, 45);
    try {
      const [c1, c2] = await Promise.all([
        releaseExpiredReservations(30, admin.id),
        releaseExpiredReservations(30, admin.id),
      ]);
      const inv = await prisma.inventory.findUnique({ where: { productId: p.id } });
      console.log(
        `[T6 Idempotent Expiry Cleanup] c1=${c1} c2=${c2} stock=${inv?.stockQuantity} reserved=${inv?.reservedQuantity}`
      );
      if (inv?.stockQuantity !== 5 || inv?.reservedQuantity !== 0) {
        throw new Error("T6 failed!");
      }
    } finally {
      await cleanup([p.id], [o.id]);
    }
  }

  console.log("ALL_CONCURRENCY_MATRIX_TESTS_PASSED");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
