import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { HeroSection } from "@/components/home/HeroSection";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { ProductShowcaseSection } from "@/components/home/ProductShowcaseSection";
import { LatestOffers } from "@/components/home/LatestOffers";
import { RepairServiceBanner } from "@/components/home/RepairServiceBanner";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { StoreInfoSection } from "@/components/home/StoreInfoSection";
import { listProducts } from "@/lib/data/store-service";
import type { ProductRecord } from "@/types/domain";
import type { ProductSummary } from "@/types/store";

function toSummary(p: ProductRecord): ProductSummary {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    categorySlug: p.categorySlug,
    price: p.sellingPrice,
    originalPrice: p.originalPrice ?? undefined,
    image: p.images[0]?.url || "/images/hero-smartphone.jpg",
    badge: p.isTrending ? "Trending" : p.isFeatured ? "Featured" : undefined,
    inStock: p.stockQuantity > 0,
    rating: p.rating,
    specs: Object.values(p.specifications).slice(0, 3),
    colors: p.variants
      .map((v) => v.colorHex)
      .filter((c): c is string => Boolean(c)),
  };
}

async function LiveProductShowcases() {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const all = await listProducts();

  const smartphones = all
    .filter((p) => p.categorySlug === "smartphones")
    .slice(0, 4)
    .map(toSummary);

  const accessories = all
    .filter((p) =>
      [
        "chargers-and-cables",
        "earphones-and-headphones",
        "power-banks",
        "back-covers",
        "screen-protectors",
        "mobile-accessories",
      ].includes(p.categorySlug)
    )
    .slice(0, 4)
    .map(toSummary);

  const appliances = all
    .filter((p) =>
      ["televisions", "refrigerators", "inverters", "batteries"].includes(
        p.categorySlug
      )
    )
    .slice(0, 4)
    .map(toSummary);

  return (
    <>
      <ProductShowcaseSection
        eyebrow="Flagship & 5G"
        title="Trending Smartphones"
        subtitle="Latest releases with official brand warranty and instant UPI offers."
        viewAllHref="/shop?category=smartphones"
        viewAllLabel="Shop all smartphones"
        products={smartphones}
        surface="white"
      />
      <ProductShowcaseSection
        eyebrow="Everyday Essentials"
        title="Best-Selling Accessories"
        subtitle="GaN fast chargers, ANC earbuds, power banks, and protective cases."
        viewAllHref="/shop?category=mobile-accessories"
        viewAllLabel="Shop all accessories"
        products={accessories}
        surface="muted"
      />
      <LatestOffers />
      <RepairServiceBanner />
      <ProductShowcaseSection
        eyebrow="Home & Power"
        title="Featured Home Appliances"
        subtitle="4K QLED Smart TVs, convertible refrigerators, inverters, and tubular batteries."
        viewAllHref="/shop?category=televisions"
        viewAllLabel="Explore appliances"
        products={appliances}
        surface="white"
      />
    </>
  );
}

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <CategoryGrid />
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
      <TestimonialsSection />
      <StoreInfoSection />
    </>
  );
}
