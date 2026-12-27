import type { ProductRecord } from "@/types/domain";
import type { ProductSummary } from "@/types/store";

export function toSummary(p: ProductRecord): ProductSummary {
  const sample = p.isDemo || p.slug.startsWith("demo-");
  return {
    id: p.id,
    isDemo: p.isDemo,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    categorySlug: p.categorySlug,
    price: p.sellingPrice,
    originalPrice: p.originalPrice ?? undefined,
    image: p.images[0]?.url || "/images/hero-smartphone.jpg",
    badge: p.isTrending ? "Trending" : p.isFeatured ? "Featured" : undefined,
    inStock: !sample && p.stockQuantity > 0 && (!p.variants.length || p.variants.some(v => v.stockQuantity > 0)),
    quickAddLimit: sample || p.variants.length ? undefined : p.stockQuantity,
    rating: p.rating,
    specs: Object.values(p.specifications).slice(0, 3),
    colors: p.variants
      .map((v) => v.colorHex)
      .filter((c): c is string => Boolean(c)),
  };
}
