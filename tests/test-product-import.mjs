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
globalThis.fetch=async url=>url==="https://example.invalid/go"
  ? new Response(null,{status:301,headers:{location:"/phone-2"}})
  : pages.has(url)?new Response(pages.get(url)):new Response("",{status:404});
async function load(url){
  const response=await POST(new Request("https://example.invalid/api",{method:"POST",body:JSON.stringify({url})}));
  const body=await response.json();
  assert.equal(response.status,200,body.error);
  return body.imported;
}
try {
  const samsung="https://www.samsung.com/in/smartphones/galaxy-z-flip8/";
  const junk="<p>Storage: Not available in this combination</p><p>Display: Durability</p><p>Colour: tooltip Close</p>";
  assert.deepEqual(extractSpecs(junk,"smartphones"),{});
  pages.set(samsung+"buy/","<title>Buy Galaxy Z Flip8</title>"+junk+"<li>256 GB｜12 GB</li><li>512 GB｜12 GB</li>");
  pages.set(samsung,"<p>Galaxy Z Flip8 is powered by Exynos 2600 for Galaxy</p><p>A typical battery capacity of 4300 mAh</p>");
  const flip=await load(samsung+"buy/");
  assert.equal(flip.specifications.RAM,"12 GB");
  assert.equal(flip.specifications.Battery,"4300 mAh");
  assert.equal(flip.specifications.Processor,"Exynos 2600");
  assert.equal(flip.specifications.Colour,undefined);
  assert.equal(flip.specifications.Storage,undefined);
  assert.deepEqual(flip.options.Storage,["256GB","512GB"]);
  assert.equal(flip.options.Colour.length,4);
  assert.equal(flip.suggestedPrice,undefined);
  assert.match(flip.specifications.Display,/AMOLED/);
  console.log("PASS: Galaxy Z Flip8 India buy page, variant choices and placeholder removal");
  const shop="https://www.apple.com/in/shop/buy-iphone/iphone-16";
  const specs16="https://www.apple.com/in/iphone-16/specs/";
  pages.set(shop,"<title>Buy iPhone 16</title><aside>Video playback Up to 44 hours 48MP Dual Fusion camera system</aside>");
  pages.set(specs16,"<main>Capacity 128GB Size and Weight Weight: 170 g A18 chip Video playback Up to 22 hours</main>");
  const duo="https://www.apple.com/in/shop/buy-iphone/iphone-duo";
  const fallback=await load(duo);
  assert.equal(fallback.name,"iPhone Duo");
  assert.equal(fallback.referenceUsed,true);
  assert.equal(fallback.suggestedPrice,undefined);
  assert.equal(fallback.options.Storage.length,4);
  assert.match(fallback.specifications.Display,/7.6.*5.4/);
  const link="https://example.invalid/phone-2";
  pages.set(link,'<title>Phone</title><a href="https://other.invalid/specs/">Ignore</a><a href="/phone-2/specs/">Specs</a>');
  pages.set(link+"/specs/","<table><tr><th>RAM</th><td>8 GB</td></tr></table>");
  assert.equal((await load(link)).specifications.RAM,"8 GB");
  assert.equal((await load("https://example.invalid/go")).name,"Phone");
  console.log("PASS: Duo reference fallback, same-origin redirect and linked technical details");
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
