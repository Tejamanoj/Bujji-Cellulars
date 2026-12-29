import { cacheLife, cacheTag } from "next/cache";
import { getCategories, listProducts } from "@/lib/data/store-service";
import { toSummary } from "@/lib/data/product-summary";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";

export const metadata: Metadata = {
  title: "Shop Smartphones, Accessories & Electronics",
  description:
    "Browse smartphones, chargers, earbuds, power banks, back covers, inverters, batteries, refrigerators, and smart TVs at Bujji Cellulars.",
};

async function initialCatalog() {
  "use cache";
  cacheTag("products");
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const [all, categories] = await Promise.all([listProducts(), getCategories()]);
  const active = new Set(all.map(p => p.categorySlug));
  return {
    items: all.slice(0,12).map(toSummary),
    total: all.length,
    categories: categories.filter(c => active.has(c.slug)),
    brands: Array.from(new Set(all.map(p => p.brand))).sort(),
  };
}

async function ShopCatalog() {
  const initial = await initialCatalog();
  return <ShopCatalogClient initial={initial} />;
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="h-10 w-64 animate-pulse rounded-xl bg-[#F4F6FA]" />
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA]"
              />
            ))}
          </div>
        </div>
      }
    >
      <ShopCatalog />
    </Suspense>
  );
}
