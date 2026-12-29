// Isolated checks. No credentials or database needed.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const load = createRequire(import.meta.url);
const {catalogFilter, isDemoProduct} = load("../src/lib/data/demo-records.ts");
const {demoProducts} = load("../src/lib/data/demo-products.ts");
const {merchantUpi, publicContact} = load("../src/lib/store-details.ts");
const real = {...demoProducts[0],slug:"real-product-1234",isDemo:false};
const excluded = product => catalogFilter.NOT.some(rule =>
  Object.entries(rule).every(([key,value]) => typeof value === "object" ?
    product[key].startsWith(value.startsWith) : product[key] === value));
for (const p of [...demoProducts, {...real,isDemo:true}, {...real,slug:"demo-phone"}]) {
  assert.equal(excluded(p),true);
  assert.equal(isDemoProduct(p),true);
}
assert.equal(excluded(real),false);
assert.equal(isDemoProduct(real),false);
assert.equal(merchantUpi("bujjicellulars@upi"),"");
assert.equal(merchantUpi("store@invalid"),"store@invalid");
const contact={storePhone:"1234567890",storeEmail:"test@example.invalid",storeAddress:"Store address"};
assert.deepEqual(publicContact(contact),contact);
assert.equal(publicContact({...contact,storePhone:"+91 98765 43210"}).storePhone,"");
console.log("PASS: original fixtures, demo flags, demo slugs, real products and store details");
