import assert from "assert";
import { DEMO_CATALOG_PRODUCTS } from "../src/lib/catalog/demo-catalog-data";
import { isDemoProduct } from "../src/lib/data/demo-records";

// 1. Exactly 12 categories x 10 products = 120 unique demo products
const byCategory = new Map<string, number>();
const slugs = new Set<string>();
for (const p of DEMO_CATALOG_PRODUCTS) {
  assert.ok(p.slug.startsWith("demo-"), `Slug must start with demo-: ${p.slug}`);
  assert.ok(!slugs.has(p.slug), `Duplicate slug: ${p.slug}`);
  slugs.add(p.slug);
  assert.ok(p.sellingPrice > 0, `Invalid sellingPrice: ${p.slug}`);
  assert.strictEqual(
    isDemoProduct({ slug: p.slug, model: p.model, name: p.name }),
    true,
    `Demo product must be blocked from real orders: ${p.slug}`
  );
  byCategory.set(p.categorySlug, (byCategory.get(p.categorySlug) || 0) + 1);
}

assert.strictEqual(byCategory.size, 12, `Expected 12 categories, got ${byCategory.size}`);
for (const [cat, count] of byCategory.entries()) {
  assert.strictEqual(count, 10, `Category ${cat} should have 10 demo products, got ${count}`);
}
assert.strictEqual(DEMO_CATALOG_PRODUCTS.length, 120);

console.log("PASS: 12 categories x 10 demo products = 120 unique sample listings verified");
console.log("PASS: All demo-* listings flagged and blocked from real orders");
