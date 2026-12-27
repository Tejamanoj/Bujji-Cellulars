// Run with node --import tsx tests/test-store-audit.mjs. No external services.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
function stub(path, exports) {
  const filename = req.resolve(path);
  req.cache[filename] = { filename, loaded:true, exports };
}
delete process.env.DATABASE_URL;
let session = null;
stub("../src/lib/auth.ts", {
  getSessionUser: async () => session,
  requireStaff: async () => ({ userId: "staff" }),
  requireSuperAdmin: async () => ({ userId: "super" }),
  AuthError: class extends Error {},
});
stub("../src/lib/notifications/admin-notify.ts", { emitAdminNotification() {} });
stub("../src/lib/notifications/customer.ts", { notifyCustomer() {} });
let lookups = 0;
let saved;
let stock = { total: 5, red: 1, blue: 2 };
const tx = {
  product: {
    findFirst: () => ({ id:"item", name:"Phone", variants:["red","blue"].map(id => ({id,name:id,isActive:true})) }),
    update() {},
  },
  $queryRaw(sql, qty) {
    assert.match(sql.join(""), /reservedQuantity/);
    stock.total -= qty;
    return [{ id:"inv", stockQuantity: stock.total, lowStockThreshold: 1 }];
  },
  productVariant: {
    updateMany({where, data}) {
      assert.equal(where.productId, "item");
      if (stock[where.id] < where.stockQuantity.gte) return {count:0};
      stock[where.id] -= data.stockQuantity.decrement;
      return {count:1};
    },
  },
  inventoryTransaction: {create() {}},
  auditLog: {create() {}},
  quickSale: {create: ({data}) => ({...data, createdAt:new Date(), items:data.items.create})},
};
const prisma = {
  repairBooking: {findFirst({where, select}) {
    lookups++;
    assert.equal(where.user.isActive, true);
    assert.equal(where.user.role.name, "CUSTOMER");
    if (where.userId !== "owner" || where.user.sessionVersion !== 3) return null;
    if (where.referenceNumber?.equals !== "REF123" && !where.customerPhone?.in?.includes("9876543210")) return null;
    const row = {referenceNumber:"REF123", status:"BOOKING_RECEIVED", finalCost:0,
      customerPhone:"private",customerName:"private",imageUrls:["private"]};
    return Object.fromEntries(Object.entries(row).filter(([k]) => select[k]));
  }},
  quickSale: {findUnique: () => null},
  storeSettings: {update({data}) { saved=data; }},
  auditLog: tx.auditLog,
  async $transaction(fn) {
    if (Array.isArray(fn)) return Promise.all(fn);
    const before = {...stock};
    try { return await fn(tx); } catch (e) { stock=before; throw e; }
  },
};
stub("../src/lib/db.ts", {prisma, isDatabaseAvailable:async()=>true});
const repairs = req("../src/app/api/repairs/route.ts");
const track = q => repairs.GET(new Request("https://example.invalid/api/repairs?query="+encodeURIComponent(q)));
assert.equal((await track("REF123")).status,401);
assert.equal(lookups,0);
session = {role:"CUSTOMER", userId:"owner", sessionVersion:3};
for (const q of ["REF123","+91 98765 43210"]) {
  const response = await track(q);
  assert.equal(response.status,200);
  assert.match(response.headers.get("cache-control"),/no-store/);
  const {booking}=await response.json();
  assert.equal(booking.finalCost,0);
  assert.equal(booking.referenceNumber,"REF123");
  assert(!JSON.stringify(booking).includes("private"));
}
session = {...session,userId:"other"};
assert.equal((await track("REF123")).status,404);
session = {...session,userId:"owner",sessionVersion:2};
assert.equal((await track("REF123")).status,404);
console.log("PASS: repair ownership, session version, private fields and zero-cost repair");
const sales = req("../src/app/api/admin/quick-sales/route.ts");
const sell = (...ids) => sales.POST(new Request("https://example.invalid/api/admin/quick-sales",{
  method:"POST", body: JSON.stringify({idempotencyKey:crypto.randomUUID(),paymentMethod:"CASH",
    items:ids.map(variantId=>({productId:"item",variantId,quantity:1,unitPrice:100}))})
}));
for(const variant of [undefined,"missing"]) assert.equal((await sell(variant)).status,409);
assert.deepEqual(stock,{total:5,red:1,blue:2});
const sale = await sell("red","blue");
assert.equal(sale.status,201);
assert.deepEqual((await sale.json()).sale.items.map(i=>i.productName),["Phone · red","Phone · blue"]);
assert.equal((await sell("blue","red")).status,409);
assert.deepEqual(stock,{total:3,red:0,blue:1});
console.log("PASS: option selection, receipt labels and simulated rollback");
const retention = req("../src/app/api/admin/storage/retention/route.ts");
const policy={paymentScreenshotRetentionDays:120,repairPhotoRetentionDays:90};
const result=await retention.PATCH(new Request("https://example.invalid/api/admin/storage/retention",{
  method:"PATCH",body:JSON.stringify(policy)
}));
assert.equal(result.status,200);
assert.deepEqual(saved,policy);
console.log("PASS: media policy leaves backup schedules untouched");
const {toSummary}=req("../src/lib/data/product-summary.ts");
const sample=toSummary({isDemo:true,slug:"sample",images:[],stockQuantity:4,variants:[],specifications:{}});
assert.equal(sample.inStock,false);
assert.equal(sample.quickAddLimit,undefined);
console.log("PASS: sample listing is not purchasable");
