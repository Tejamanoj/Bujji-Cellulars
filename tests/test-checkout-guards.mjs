// Run standalone with node --import tsx tests/test-checkout-guards.mjs.
// In-memory Prisma stand-in: exercises service branches, not PostgreSQL locking.
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
delete process.env.DATABASE_URL;
function stub(path, exports) {
  const filename = require.resolve(path);
  require.cache[filename] = { filename, loaded: true, exports };
}
let db;
function reset() {
  db = { stock: 5, held: 0, red: 1, orders: {}, demo: false };
}
reset();
const tx = {
  product: {
    findUnique: () => ({ id: "phone", isActive: true, isDemo: db.demo, slug: "phone",
      name: "Phone", model: "Phone", sellingPrice: 1000,
      inventory: { stockQuantity: db.stock, reservedQuantity: db.held },
      variants: [{ id: "red", name: "Red", isActive: true, stockQuantity: db.red }] }),
    update: () => ({}),
  },
  productVariant: {
    updateMany({ where, data }) {
      if (where.id !== "red" || db.red < where.stockQuantity.gte) return { count: 0 };
      db.red -= data.stockQuantity.decrement;
      return { count: 1 };
    },
    update({ data }) { db.red += data.stockQuantity.increment; },
  },
  $executeRaw(sql, quantity) {
    const add = sql.join("").includes('"reservedQuantity" +');
    db.held += add ? quantity : -quantity;
    return 1;
  },
  $queryRaw(sql, quantity) {
    if (sql.join("").includes("FOR UPDATE")) return [];
    if (sql.join("").includes('"stockQuantity" -')) {
      db.stock -= quantity;
      db.held -= quantity;
    } else db.stock += quantity;
    return [{ id: "inventory", stockQuantity: db.stock, lowStockThreshold: 1 }];
  },
  inventoryTransaction: { create() {} }, auditLog: { create() {} },
  order: {
    findUnique: ({ where }) => structuredClone(db.orders[where.id]),
    findMany: () => Object.values(db.orders).filter(o => o.status === "PENDING_PAYMENT").map(o => structuredClone(o)),
    updateMany({ where, data }) {
      const o = db.orders[where.id];
      if (!o || o.status !== where.status) return { count: 0 };
      Object.assign(o, data);
      return { count: 1 };
    },
    create({ data }) {
      if (db.orders[data.id]) throw new Error("unique order");
      return db.orders[data.id] = { ...data, items: data.items.create, createdAt: new Date(),
        updatedAt: new Date(), payment: { id: data.id, ...data.payment.create } };
    },
  },
  payment: {
    update({ where, data }) { Object.assign(db.orders[where.id].payment, data); },
    findMany: () => [],
  },
  storeSettings: { findUnique: () => ({ maxCodAmount: 25000, codFee: 0,
    upiId: "test@invalid", freeDeliveryAbove: 2000, standardDeliveryFee: 99, codEnabled: true, upiEnabled: true }) },
};
let queue = Promise.resolve();
const prisma = { ...tx, $transaction(fn) {
  const work = queue.then(async () => {
    const snapshot = structuredClone(db);
    try { return await fn(tx); } catch (error) { db = snapshot; throw error; }
  });
  queue = work.catch(() => {});
  return work;
} };
stub("../src/lib/db.ts", { prisma, isDatabaseAvailable: async () => true });
stub("../src/lib/notifications/customer.ts", { notifyCustomer() {} });
stub("../src/lib/notifications/admin-notify.ts", { emitAdminNotification() {} });
const service = require("../src/lib/data/store-service.ts");
const { checkoutOrderSchema } = require("../src/lib/validations/schemas.ts");
const order = (qty = 1) => ({ checkoutKey: randomUUID(), expectedTotal: qty * 1000,
  paymentMethod: "CASH_ON_DELIVERY", fulfillmentType: "STORE_PICKUP",
  customerName: "Test Customer", customerEmail: "test@example.invalid", customerPhone: "9000000000",
  items: [{ productId: "phone", variantId: "red", quantity: qty }] });
const place = input => service.placeOrderTransaction(checkoutOrderSchema.parse(input), "customer");
const stock = () => [db.stock, db.held, db.red, Object.keys(db.orders).length];
await assert.rejects(place(order(2)), /stock/);
await assert.rejects(place({ ...order(), expectedTotal: 900 }), /total changed/);
await assert.rejects(place({ ...order(), couponCode: "TEN" }), /Coupon/);
db.demo = true;
await assert.rejects(place(order()), /unavailable/);
db.demo = false;
assert.deepEqual(stock(), [5,0,1,0]);
const race = await Promise.allSettled([place(order()), place(order())]);
assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
assert.deepEqual(stock(), [5,1,0,1]);
const cancel = id => service.updateOrderStatusAdmin(id, "CANCELLED", "staff");
await cancel(Object.keys(db.orders)[0]);
await cancel(Object.keys(db.orders)[0]);
assert.deepEqual(stock(), [5,0,1,1]);
reset();
db.red = 5;
await assert.rejects(place({ ...order(2), couponCode: "TEN", expectedTotal: 1800 }), /Coupons are no longer available/);
assert.deepEqual(stock(), [5,0,5,0]);
const input = { ...order(2), expectedTotal: 2000 };
const repeated = await Promise.allSettled([place(input), place(input)]);
assert.equal(repeated.filter(r => r.status === "fulfilled").length, 1);
await assert.rejects(place(input), /already ordered/);
assert.deepEqual(stock(), [5,2,3,1]);
const id = Object.keys(db.orders)[0];
assert.equal(db.orders[id].totalAmount, 2000);
assert.equal(db.orders[id].discountAmount, 0);
await service.verifyOrderPaymentAdmin(id, "CASH_COLLECTED", "", "staff");
assert.deepEqual(stock(), [3,0,3,1]);
await cancel(id);
assert.deepEqual(stock(), [5,0,5,1]);
reset();
await place({ ...order(), paymentMethod: "UPI_QR" });
await service.releaseExpiredReservations(0);
assert.deepEqual(stock(), [5,0,1,1]);
console.log("Checkout simulations passed");
