import assert from "node:assert/strict";
import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
delete process.env.DATABASE_URL;
function stub(path,exports) {
  const filename=req.resolve(path);
  req.cache[filename]={filename,loaded:true,exports};
}
const calls=[];
const prisma=Object.fromEntries(["order","repairBooking","product","user","inventoryTransaction","category","auditLog","customization"].map(name=>[
  name,{findMany:async()=>{calls.push(name);return [];}}
]));
stub("../src/lib/db.ts",{isDatabaseAvailable:async()=>true,prisma});
stub("../src/lib/auth.ts",{requireAdmin:async()=>({userId:"staff"}),AuthError:class extends Error{}});
const {GET}=req("../src/app/api/admin/overview/route.ts");
for(const [scope,expected] of Object.entries({
  orders:["order"],repairs:["repairBooking"],inventory:["product","inventoryTransaction"],customers:["order","repairBooking","user"],
})){
  calls.length=0;
  const res=await GET(new Request("https://example.invalid/api/admin/overview?scope="+scope));
  const data=await res.json();
  assert.equal(res.status,200,data.error);
  assert.deepEqual(Object.keys(data),scope==="inventory"?["products","inventoryTransactions"]:[scope]);
  assert.deepEqual(calls.sort(),expected.sort());
  console.log("PASS:",scope,"only queried",calls.join(", "));
}
