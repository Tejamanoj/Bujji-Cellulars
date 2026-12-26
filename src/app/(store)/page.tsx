import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { HeroSection } from "@/components/home/HeroSection";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { ProductShowcaseSection } from "@/components/home/ProductShowcaseSection";
import { RepairServiceBanner } from "@/components/home/RepairServiceBanner";
import { StoreInfoSection } from "@/components/home/StoreInfoSection";
import { listProducts } from "@/lib/data/store-service";
import { toSummary } from "@/lib/data/product-summary";

async function LiveProductShowcases() {
  "use cache";
  cacheTag("products");
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const all = await listProducts();

  if (!all.length) {
    return (
      <section className="mx-auto max-w-7xl px-5 py-12 text-center">
        <h2 className="text-xl font-semibold">Our catalogue is being updated</h2>
        <p className="mt-2 text-slate-600">Call the shop for availability or book a repair below.</p>
      </section>
    );
  }

  const groups = new Map<string, {slug: string; name: string; count: number; image?: string}>();
  for (const product of all) {
    const slug = product.categorySlug;
    const group = groups.get(slug) ?? { slug, name: product.category, count: 0 };
    group.count++;
    group.image ??= product.images[0]?.url;
    groups.set(slug, group);
  }
  const categories = Array.from(groups.values());
  return (
    <>
      <CategoryGrid categories={categories} />
      <ProductShowcaseSection
        eyebrow="Shop"
        title="Our products"
        subtitle="Select a product for prices and availability."
        viewAllHref="/shop"
        products={all.slice(0, 8).map(toSummary)}
      />
    </>
  );
}

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-80 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA]"
                />
              ))}
            </div>
          </div>
        }
      >
        <LiveProductShowcases />
      </Suspense>
      <RepairServiceBanner />
      <StoreInfoSection />
    </>
  );
}
