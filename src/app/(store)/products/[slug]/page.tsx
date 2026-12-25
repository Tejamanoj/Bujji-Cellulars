import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { getProductBySlug, listProducts } from "@/lib/data/store-service";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

async function getCachedProductWithRelated(slug: string) {
  "use cache";
  cacheTag("products");
  cacheLife({ stale: 60, revalidate: 300, expire: 900 });
  const product = await getProductBySlug(slug);
  if (!product) {
    return null;
  }
  const sameCategory = await listProducts({ category: product.categorySlug });
  const related = sameCategory.filter((p) => p.id !== product.id).slice(0, 4);
  return { product, related };
}

async function ProductContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCachedProductWithRelated(slug);
  if (!data) {
    notFound();
  }

  return <ProductDetailClient product={data.product} related={data.related} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <div className="aspect-[4/3] animate-pulse rounded-3xl bg-[#F4F6FA]" />
            <div className="space-y-4">
              <div className="h-8 w-3/4 animate-pulse rounded-xl bg-[#F4F6FA]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#F4F6FA]" />
              <div className="h-12 w-1/2 animate-pulse rounded-xl bg-[#F4F6FA]" />
            </div>
          </div>
        </div>
      }
    >
      <ProductContent params={params} />
    </Suspense>
  );
}
