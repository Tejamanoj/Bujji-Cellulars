import assert from "node:assert/strict";
import {createRequire} from "node:module";
const req=createRequire(import.meta.url);
function stub(path,exports) {
  const filename=req.resolve(path);
  req.cache[filename]={filename,loaded:true,exports};
}
let writes=0, audit=0, allow=true;
class AuthError extends Error {status=403;}
stub("../src/lib/auth.ts",{AuthError,requireAdmin:async()=>{
  if(!allow) throw new AuthError("Forbidden");
  return {userId:"staff"};
}});
stub("next/cache",{revalidateTag(){},revalidatePath(){}});
stub("../src/lib/data/store-service.ts",{invalidateCatalogCache(){}});
const tx={
  category:{findUniqueOrThrow:async()=>({id:"cat"})},
  brand:{upsert:async()=>({id:"brand"})},
  product:{update:async({where,data})=>{
    assert.equal(where.id,"old");
    for(const key of ["inventory","variants","slug","stockQuantity","purchasePrice"]) assert.ok(!(key in data));
    assert.equal(data.specifications.OS,"iOS");
    assert.equal(data.images.create.length,1);
    writes++;
    return {id:"old",slug:"stable"};
  }},
  auditLog:{create:async()=>{audit++}}
};
stub("../src/lib/db.ts",{isDatabaseAvailable:async()=>true,prisma:{$transaction:fn=>fn(tx)}});
const {PUT}=req("../src/app/api/admin/products/[id]/route.ts");
const edit=async price=>PUT(new Request("https://example.invalid/",{method:"PUT",body:JSON.stringify({
  name:"Phone",model:"Standard",categorySlug:"smartphones",brand:"Apple",sellingPrice:price,
  warrantyInfo:"Store warranty",description:"Phone description",imageUrl:"/phone.jpg",
  extraImages:["/phone.jpg"],stockQuantity:999,specifications:{OS:"iOS"},purchasePrice:null,isActive:true
})}),{params:Promise.resolve({id:"old"})});
assert.equal((await edit(20000)).status,200);
assert.equal((await edit(-1)).status,400);
allow=false;
assert.equal((await edit(20000)).status,403);
assert.equal(writes,1);
assert.equal(audit,1);
console.log("PASS: edit existing product, preserve inventory, variants, cost and slug, reject invalid and unauthorized updates (mock)");
