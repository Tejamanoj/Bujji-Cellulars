// Run only against a fresh disposable PostgreSQL cluster on loopback.
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { createSessionToken } from "../src/lib/auth";
import { POST as sell } from "../src/app/api/admin/quick-sales/route";
import { POST as pay } from "../src/app/api/admin/repairs/[id]/payments/route";
import { generateBusinessReport } from "../src/lib/reports/business-reports";
import { createProductAdmin, getProductBySlug, listProducts } from "../src/lib/data/store-service";
import headers from "next/headers";

async function run() {
  assert.equal(process.env.DATABASE_URL, "postgresql://tester@127.0.0.1:55679/postgres");
  assert.equal(await prisma.user.count(), 0);
  const user = await prisma.user.create({ data: {
    name: "Test", email: "shop@example.invalid", passwordHash: "disabled",
    role: { create: { name: "SHOP_OWNER" } },
  } });
  const jti = crypto.randomUUID();
  const sessionVersion = user.sessionVersion;
  const userId = user.id;
  await prisma.adminSession.create({ data: { jti, userId, sessionVersion, expiresAt: new Date(Date.now()+3600000) } });
  const value = await createSessionToken({ jti, sessionVersion, userId, role: "SHOP_OWNER", email: user.email, name: user.name });
  Object.defineProperty(headers, "cookies", { value: async () => ({ get: () => ({ value }) }) });
  const product = await prisma.product.create({ data: {
    name: "Sample", slug: "sample", model: "Test", description: "Test", specifications: {},
    purchasePrice: 40, sellingPrice: 100, warrantyInfo: "None",
    category: { create: { name: "Test", slug: "test" } },
    brand: { create: { name: "Test", slug: "test" } },
    inventory: { create: { stockQuantity: 10, reservedQuantity: 2 } },
  } });
  const draft = await createProductAdmin({
    name: "Draft", model: "Example", brand: "Test", categorySlug: "test",
    description: "Test product", sellingPrice: 200, purchasePrice: 90, isActive: false,
    stockQuantity: 5, imageUrl: "/one.jpg", extraImages: ["/two.jpg"], specifications: {}, warrantyInfo: "None",
  }, userId);
  assert.equal(draft.images.length, 2);
  assert.equal(await getProductBySlug(draft.slug), null);
  assert.equal(JSON.stringify(await listProducts()).includes("purchasePrice"), false);
  const repair = await prisma.repairBooking.create({ data: {
    referenceNumber: "test", customerName: "Test", customerPhone: "0000000000",
    mobileBrand: "Sample", deviceModel: "Sample", repairCategory: "DISPLAY_REPLACEMENT",
    issueDescription: "Test", preferredDate: new Date(),
  } });
  const request = (data: object) => new Request("http://localhost", { method: "POST", body: JSON.stringify(data) });
  const sale = () => sell(request({ idempotencyKey: "test-sale", paymentMethod: "CASH",
    items: [{ productId: product.id, unitPrice: 100, quantity: 2 }] }));
  const payment = (key = "test-advance", kind = "ADVANCE") => pay(request({
    idempotencyKey: key, method: "UPI", amount: 50, kind,
  }), { params: Promise.resolve({ id: repair.id }) });
  for (const submit of [sale, () => payment()]) {
    const results = await Promise.all(Array.from({ length: 4 }, () => submit()));
    assert.deepEqual(results.map(r => r.status).sort(), [201,409,409,409]);
    assert.equal((await submit()).status, 409);
  }
  const createdAt = new Date(Date.now() - 120000);
  await prisma.quickSale.updateMany({ data: { createdAt } });
  await prisma.repairPayment.updateMany({ data: { createdAt } });
  assert.equal((await sale()).status, 409);
  assert.equal((await payment()).status, 409);
  await prisma.quickSale.updateMany({ data: { createdAt: new Date() } });
  await prisma.repairPayment.updateMany({ data: { createdAt: new Date() } });
  assert.equal(await prisma.quickSale.count(), 1);
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { productId: product.id } })).stockQuantity, 8);
  assert.equal(await prisma.repairPayment.count(), 1);
  await Promise.all([payment("second"), payment("another")]);
  assert.equal(Number((await prisma.repairBooking.findFirstOrThrow()).advancePaid), 150);
  await payment("refund", "REFUND");
  const { kpis } = await generateBusinessReport("today");
  assert.equal(kpis.shopCollections, 200);
  assert.equal(kpis.repairRevenueCollected, 100);
  await prisma.adminSession.delete({ where: { jti } });
  assert.equal((await sale()).status, 401);
  console.log("ISOLATED_BILLING_PASSED");
}
run().finally(() => prisma.$disconnect());
