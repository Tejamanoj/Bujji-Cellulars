// Synthetic fixtures only. Run: node --import tsx tests/test-commercial-payments.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
delete process.env.DATABASE_URL;
function stub(path, exports) {
  const filename = req.resolve(path);
  req.cache[filename] = {filename,loaded:true,exports};
}
let session = null;
stub("../src/lib/auth.ts", {
  AuthError: class extends Error {},
  requireStaff: async () => ({ userId:"staff" }),
  getSessionUser: async () => session,
});
stub("../src/lib/notifications/admin-notify.ts",{emitAdminNotification(){}});
stub("../src/lib/notifications/customer.ts",{notifyCustomer(){}});
const {codProblem,discountProblem,paymentWindowMs} = req("../src/lib/payment-rules.ts");
assert.equal(paymentWindowMs, 10 * 60_000);
const addr = {postalCode:"522414",city:"Dachepalli"};
assert.equal(codProblem(25000,25000,"522414",addr),"");
assert.equal(codProblem(25000,25000,"Other, DACHEPALLI",addr),"");
assert.equal(codProblem(25000,25000,null),"");
assert.ok(codProblem(25000,25000,null,addr));
assert.ok(codProblem(25000,25000,"111111",addr));
assert.ok(codProblem(25000.01,25000,"522414",addr));
assert.equal(discountProblem(100,100),"");
assert.ok(discountProblem(100,100.01));
assert.ok(discountProblem(100,0.001));
assert.ok(discountProblem(100,-1));
console.log("PASS: COD limits, store pickup, delivery locations and discount boundaries");

let released = 0, variants = 0, submitted = 0, transactions = 0;
const now = Date.now();
const order = {id:"one",userId:"buyer",status:"PENDING_PAYMENT",stockDeducted:false,
  createdAt:new Date(now-paymentWindowMs),orderNumber:"TEST",
  items:[{id:"held_1",productId:"phone",variantId:"red",quantity:1}],
  payment:{id:"pay",method:"UPI_QR",status:"AWAITING_PAYMENT",screenshotUrl:null}};
const asset = {ownerId:"buyer",isPrivate:true,folder:"payments"};
const tx = {
  $queryRaw:async()=>[],
  $executeRaw:async(sql,qty)=>{released+=qty;},
  order:{findUnique:()=>order,updateMany:({data})=>{Object.assign(order,data);return {count:1};},update(){}},
  productVariant:{update:({data})=>{variants+=data.stockQuantity.increment;}},
  auditLog:{create(){}},
  repairBooking:{findFirst:async()=>null},
  payment:{findFirst:async()=>null,update:({data})=>{submitted++; Object.assign(order.payment,data);}},
};
const prisma = {
  user:{findFirst:({where})=>where.sessionVersion===1 ? {id:"buyer"} : null},
  uploadedAsset:{findUnique:()=>asset},
  quickSale:{findUnique:()=>null},
  $transaction:fn=>{transactions++; return fn(tx);},
};
stub("../src/lib/db.ts",{prisma,isDatabaseAvailable:async()=>true});
const quick=req("../src/app/api/admin/quick-sales/route.ts");
const sale=await quick.POST(new Request("https://example.invalid/api/admin/quick-sales",{
  method:"POST",body:JSON.stringify({idempotencyKey:"test-discount",paymentMethod:"CASH",discount:150,
    items:[{productId:"phone",quantity:1,unitPrice:100}]})}));
assert.equal(sale.status,400);
assert.match((await sale.json()).error,/subtotal/);
assert.equal(transactions,0);
console.log("PASS: excessive discount blocked before inventory mutation");
const service=req("../src/lib/data/store-service.ts");
const route=req("../src/app/api/orders/[id]/payment-proof/route.ts");
const proof={screenshotUrl:"/api/uploads/asset/test_image"};
const send=()=>route.POST(new Request("https://example.invalid/proof",{
  method:"POST",body:JSON.stringify(proof)}),{params:Promise.resolve({id:"one"})});
assert.equal((await send()).status,401);
session={role:"CUSTOMER",userId:"buyer",sessionVersion:2};
assert.equal((await send()).status,401);
session.sessionVersion=1;
for(const owner of [null,"different"]) {
  asset.ownerId=owner;
  assert.equal((await send()).status,403);
}
asset.ownerId="buyer";
order.userId="different";
assert.equal((await send()).status,403);
order.userId="buyer";
assert.equal(submitted,0);
console.log("PASS: sign-in, active session, order ownership and screenshot ownership");
const originalNow=Date.now;
try {
  Date.now=()=>now;
  assert.equal((await send()).status,409);
  assert.equal(order.status,"CANCELLED");
  assert.equal((await send()).status,409);
  assert.deepEqual([released,variants,submitted],[1,1,0]);
  order.status="PENDING_PAYMENT";
  order.createdAt=new Date(now-paymentWindowMs+1);
  assert.equal((await send()).status,200);
  assert.equal((await send()).status,409);
  order.createdAt=new Date(now-paymentWindowMs-10000);
  order.payment.status="REJECTED";
  await service.submitOrderPaymentProof(order.id,proof,"buyer");
  assert.deepEqual([released,variants,submitted],[1,1,2]);
} finally { Date.now=originalNow; }
console.log("PASS: proof deadline, one release, blocked duplicate and rejected-proof resubmission");
