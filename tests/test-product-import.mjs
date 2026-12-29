// Offline fixtures. Does not contact the store, manufacturer or database.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
delete process.env.DATABASE_URL;
function stub(path, exports) {
  const filename = req.resolve(path);
  req.cache[filename] = { filename, loaded:true, exports };
}
stub("../src/lib/auth.ts", { requireAdmin: async () => ({userId:"staff"}), AuthError:class extends Error {} });
stub("../src/lib/security/ssrf.ts", {validateSafeExternalUrl: async url => new URL(url)});
stub("../src/lib/security/rate-limit.ts", {getClientIp:()=>"",checkRateLimit:()=>({allowed:true})});
let saved;
const category={id:"c",name:"Smartphones",slug:"smartphones"};
const brand={id:"b",slug:"apple",name:"Apple"};
stub("../src/lib/db.ts", {isDatabaseAvailable:async()=>true,prisma:{
  category:{findUnique:()=>category},brand:{upsert:()=>brand},auditLog:{create:()=>({})},
  product:{create:({data})=>{
    saved=data.specifications;
    return {...data,id:"item",category,brand,images:data.images.create,variants:data.variants.create,
      reviews:[],inventory:data.inventory.create,createdAt:new Date(),updatedAt:new Date()};
  }}
}});
const {POST} = req("../src/app/api/admin/catalog/import-url/route.ts");
const {pastedSpecs} = req("../src/lib/catalog/specifications.ts");
const {extractSpecs} = req("../src/lib/catalog/import-specs.ts");
const {productInputSchema} = req("../src/lib/validations/schemas.ts");
const {createProductAdmin} = req("../src/lib/data/store-service.ts");
const apple="https://www.apple.com/in/iphone-17/";
const product = data => '<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const pages = new Map([
  [apple,product({"@type":"Product",name:"iPhone 17",offers:{price:"₹85,000",priceCurrency:"INR"}})],
  [apple+"specs/","<main><h2>Finish</h2><p>Black, White, Sage</p><p>Aluminium</p><h2>Capacity</h2><ul><li>256GB</li><li>512GB</li></ul><h2>Size and Weight</h2><p>Weight: 177 g</p><p>Chip</p><p>A19 chip</p></main>"],
  ["https://example.invalid/phone",product({"@graph":[{"@type":"WebPage",mainEntity:{
    "@type":"Product",name:"Demo",color:"Blue",additionalProperty:[
      {name:"RAM",value:8,unitText:"GB"},{name:"Rear Camera",value:"48 MP"},{name:"Glass",value:"Shield"},{name:"__proto__",value:"ignored"}]
  }}]})+" ".repeat(505000)+"<table><tr><th>Storage (GB)</th><td>128</td></tr></table><dl><dt>Battery Capacity</dt><dd>5000 mAh</dd></dl>"],
]);
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>pages.has(url)?new Response(pages.get(url)):new Response("",{status:404});
async function load(url){
  const response=await POST(new Request("https://example.invalid/api",{method:"POST",body:JSON.stringify({url})}));
  const body=await response.json();
  assert.equal(response.status,200,body.error);
  return body.imported;
}
try {
  const shop="https://www.apple.com/in/shop/buy-iphone/iphone-16";
  const specs16="https://www.apple.com/in/iphone-16/specs/";
  pages.set(shop,"<title>Buy iPhone 16</title><aside>Video playback Up to 44 hours 48MP Dual Fusion camera system</aside>");
  pages.set(specs16,"<main>Capacity 128GB Size and Weight Weight: 170 g A18 chip Video playback Up to 22 hours</main>");
  const phone=await load(shop);
  assert.equal(phone.specsUrl,specs16);
  assert.equal(phone.name,"iPhone 16");
  assert.equal(phone.specifications.Processor,"A18");
  assert.equal(phone.specifications.Storage,"128GB");
  assert.match(phone.specifications.Battery,/22 hours/);
  assert.match(phone.specifications.Camera,/12 MP/);
  assert.equal(phone.specifications.Colour,undefined);
  assert.equal(phone.options.Colour.length,5);
  assert.equal(phone.specifications.RAM,undefined);
  pages.set(specs16,"<main>Capacity 128GB 256GB Size and Weight</main>");
  assert.equal((await load(shop)).specifications.Storage,undefined);
  pages.delete(specs16);
  assert.equal((await load(shop)).specifications.Weight,"170 g");
  pages.set(shop+"-plus","<title>iPhone 16 Plus</title>");
  assert.equal((await load(shop+"-plus")).specifications.Weight,undefined);
  console.log("PASS: iPhone 16 shop URL, comparison exclusion, capacity selection and model isolation");
  const item=await load(apple);
  assert.equal(item.suggestedPrice,85000);
  assert.deepEqual(item.options.Storage,["256GB","512GB"]);
  assert.deepEqual(item.options.Colour,["Black","White","Sage"]);
  assert.equal(item.specifications.Storage,undefined);
  assert.equal(item.specifications.RAM,undefined);
  assert.equal(item.specifications.Processor,"A19");
  const chosen={...item.specifications,Colour:"Sage",Storage:"256GB"};
  const input=productInputSchema.parse({...item,categorySlug:"smartphones",stockQuantity:1,
    description:"Test fixture only",imageUrl:"/phone.jpg",sellingPrice:item.suggestedPrice,
    warrantyInfo:"Test warranty",specifications:chosen});
  const result=await createProductAdmin(input,"staff");
  assert.deepEqual(saved,chosen);
  assert.deepEqual(result.specifications,chosen);
  pages.delete(apple+"specs/");
  assert.equal((await load(apple)).referenceUsed,true);
  const other=await load("https://example.invalid/phone");
  assert.deepEqual(other.specifications,{RAM:"8 GB",Camera:"48 MP",Glass:"Shield",Colour:"Blue",Storage:"128 GB",Battery:"5000 mAh"});
  assert.deepEqual(pastedSpecs("RAM: 12 GB\nStorage\t256 GB\nProcessor\nA19\nColour: Blue","smartphones"),
    {RAM:"12 GB",Storage:"256 GB",Processor:"A19",Colour:"Blue"});
  assert.deepEqual(extractSpecs("<div><span>Display Size</span><span>55 inch</span></div>","televisions"),{"Screen Size":"55 inch"});
  assert.deepEqual(extractSpecs("","smartphones",{description:"8GB RAM, 128GB storage, 5000 mAh"}),{RAM:"8GB",Storage:"128GB",Battery:"5000 mAh"});
  assert.deepEqual(extractSpecs("<p>Nothing listed</p>","smartphones"),{});
  console.log("PASS: iPhone specs, variant choice, fallback, JSON-LD, tables, pasted specs and mock product save");
} finally {globalThis.fetch=originalFetch;}
