import "dotenv/config";
import crypto from "crypto";
import { prisma } from "../src/lib/db";
import { placeOrderTransaction } from "../src/lib/data/store-service";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runDatabaseConcurrencyTest() {
  console.log("\n=== 1. DATABASE CONCURRENCY TEST (25 simultaneous buyers for 3 units) ===");
  const testSlug = `load-test-device-${crypto.randomBytes(3).toString("hex")}`;
  const cat = await prisma.category.findFirst({ where: { slug: "smartphones" } });
  const brand = await prisma.brand.findFirst();
  if (!cat || !brand) {
    throw new Error("Missing seeded category or brand for concurrency test.");
  }

  const product = await prisma.product.create({
    data: {
      name: "Concurrency Stress Test Phone",
      slug: testSlug,
      model: "STRESS-01",
      description: "Temporary product for atomic inventory concurrency verification.",
      specifications: { Test: "Atomic Reservation" },
      sellingPrice: 10000,
      warrantyInfo: "Test",
      isActive: true,
      categoryId: cat.id,
      brandId: brand.id,
      inventory: {
        create: {
          stockQuantity: 3,
          reservedQuantity: 0,
          lowStockThreshold: 1,
        },
      },
    },
  });

  const buyers = 25;
  const createdOrderIds: string[] = [];
  let succeeded = 0;
  let rejected = 0;
  let buyer: { id: string } | undefined;

  try {
    buyer = await createCheckoutCustomer();
    const buyerId = buyer.id;
    const results = await Promise.allSettled(
      Array.from({ length: buyers }, (_, i) =>
        placeOrderTransaction({
          checkoutKey: crypto.randomUUID(),
          expectedTotal: Number(product.sellingPrice),
          customerName: `Load Tester ${i + 1}`,
          customerEmail: `loadtest${i + 1}@example.com`,
          customerPhone: "+919800000000",
          fulfillmentType: "STORE_PICKUP",
          upiReference: `TESTUTR${Date.now()}${i}${crypto.randomBytes(2).toString("hex")}`,
          items: [{ productId: product.id, quantity: 1 }],
        }, buyerId)
      )
    );

    for (const r of results) {
      if (r.status === "fulfilled") {
        succeeded += 1;
        createdOrderIds.push(r.value.id);
      } else {
        rejected += 1;
      }
    }

    const finalInv = await prisma.inventory.findUnique({
      where: { productId: product.id },
    });

    console.log(`Total simultaneous checkout attempts: ${buyers}`);
    console.log(`Orders succeeded (expected 3): ${succeeded}`);
    console.log(`Orders rejected due to stock lock (expected 22): ${rejected}`);
    console.log(
      `Final DB Inventory -> stockQuantity: ${finalInv?.stockQuantity}, reservedQuantity: ${finalInv?.reservedQuantity}`
    );

    if (succeeded !== 3 || rejected !== 22 || finalInv?.reservedQuantity !== 3) {
      throw new Error("CONCURRENCY INVARIANT FAILED!");
    }
    console.log("RESULT: PASS — Zero overselling, zero negative stock, exact atomic reservation.");
  } finally {
    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    await prisma.product.delete({ where: { id: product.id } });
    if (buyer) await prisma.user.delete({ where: { id: buyer.id } });
  }
}

async function runHttpStage(baseUrl: string, concurrency: number, roundsPerUser: number) {
  const endpoints = [
    "/",
    "/api/products?page=1&limit=12",
    "/api/products?search=samsung",
    "/api/products/iphone-16-pro-256gb",
  ];

  const latencies: number[] = [];
  let failures = 0;
  const startAll = performance.now();

  await Promise.all(
    Array.from({ length: concurrency }, async (_, uIdx) => {
      for (let r = 0; r < roundsPerUser; r++) {
        const path = endpoints[(uIdx + r) % endpoints.length];
        const t0 = performance.now();
        try {
          const res = await fetch(`${baseUrl}${path}`);
          await res.arrayBuffer();
          const dt = performance.now() - t0;
          latencies.push(dt);
          if (!res.ok) failures += 1;
        } catch {
          latencies.push(performance.now() - t0);
          failures += 1;
        }
      }
    })
  );

  const totalSec = (performance.now() - startAll) / 1000;
  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((s, x) => s + x, 0) / latencies.length;
  const p95 = percentile(latencies, 95);
  const p99 = percentile(latencies, 99);
  const rps = latencies.length / totalSec;
  const errRate = (failures / latencies.length) * 100;

  console.log(
    `Concurrency=${String(concurrency).padStart(3)} | Reqs=${String(latencies.length).padStart(4)} | Avg=${avg.toFixed(1)}ms | P95=${p95.toFixed(1)}ms | P99=${p99.toFixed(1)}ms | RPS=${rps.toFixed(1)} | Err=${errRate.toFixed(2)}%`
  );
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
  const baseUrl = process.env.BASE_URL || "http://localhost:3000";
  await runDatabaseConcurrencyTest();

  console.log("\n=== 2. HTTP CONCURRENT LOAD TEST (10 -> 25 -> 50 -> 100 -> 250 users) ===");
  // Warm up catalog cache once
  await fetch(`${baseUrl}/api/products?page=1&limit=12`);

  for (const level of [10, 25, 50, 100, 250]) {
    await runHttpStage(baseUrl, level, 4);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
