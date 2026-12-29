"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star, Plus } from "lucide-react";
import type { ProductSummary } from "@/types/store";
import { formatINR } from "@/lib/utilities/cn";
import { optimizeCloudinaryUrl } from "@/lib/utilities/cloudinary-url";
import { HoverLiftCard } from "@/components/ui/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { savePendingCartAction } from "@/lib/security/safe-redirect";

interface ProductCardProps {
  product: ProductSummary;
}

export function ProductCard({ product }: ProductCardProps) {
  const sample = product.isDemo || product.slug.startsWith("demo-");
  const [notice, setNotice] = useState("");
  const router = useRouter();
  const { addItem, items, isAuthenticated, showNotice } = useCart();
  const line = items.find(item => item.key === `${product.id}:default`);
  const atLimit = (line?.quantity ?? 0) >= Math.min(20, product.quickAddLimit ?? 0);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(
          ((product.originalPrice - product.price) / product.originalPrice) * 100
        )
      : null;

  const handleQuickAdd = async () => {
    if (!product.inStock || !product.quickAddLimit || atLimit) return;
    const item = {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.image,
      unitPrice: product.price,
      quantity: 1,
      maxStock: product.quickAddLimit,
    };
    if (!isAuthenticated) {
      savePendingCartAction({ ...item, redirectCheckout: false });
      showNotice("Please sign in to continue.");
      router.push(`/account?next=${encodeURIComponent(`/products/${product.slug}`)}`);
      return;
    }
    setNotice(await addItem(item));
  };

  return (
    <HoverLiftCard className="bc-item group flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-shadow duration-200 hover:shadow-lg hover:shadow-[#111827]/5">
      <Link
        href={`/products/${product.slug}`} onPointerEnter={() => router.prefetch(`/products/${product.slug}`)} onTouchStart={() => router.prefetch(`/products/${product.slug}`)}
        className="relative aspect-square sm:aspect-[5/4] w-full overflow-hidden bg-gradient-to-b from-[#f1f6ff] to-white p-4"
      >
        <div className="absolute left-1.5 top-1.5 z-10 flex flex-wrap items-center gap-1.5">
          {sample && (
            <Badge variant="neutral">Sample · Not for sale</Badge>
          )}
          {!sample && !product.inStock && (
            <Badge variant="neutral">Out of Stock</Badge>
          )}
          {!sample && product.inStock && product.badge && (
            <Badge variant="blue">{product.badge}</Badge>
          )}
          {!sample && product.inStock && discountPercent && (
            <Badge variant="success">{discountPercent}% off</Badge>
          )}
        </div>

        <Image
          src={optimizeCloudinaryUrl(product.image, 480)}
          alt={product.name}
          fill
          sizes="(max-width: 1024px) 50vw, 25vw"
          className="object-contain p-5 transition-transform duration-300 group-hover:scale-105"
        />
      </Link>

      <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
            <span className="truncate font-medium uppercase tracking-wide">
              {product.brand}
            </span>
            {product.rating > 0 && (<span className="inline-flex items-center gap-1 font-medium text-[#111827]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {product.rating.toFixed(1)}
            </span>)}
          </div>

          <Link href={`/products/${product.slug}`} onPointerEnter={() => router.prefetch(`/products/${product.slug}`)} onTouchStart={() => router.prefetch(`/products/${product.slug}`)}>
            <h3 className="mt-1.5 line-clamp-2 break-words text-sm sm:text-base font-semibold text-[#111827] transition-colors group-hover:text-[#2563EB]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2.5 hidden sm:flex flex-wrap gap-1.5">
            {product.specs.slice(0, 3).map((spec) => (
              <span
                key={spec}
                className="rounded-md bg-[#F4F6FA] px-2 py-0.5 text-[11px] font-medium text-[#64748B]"
              >
                {spec}
              </span>
            ))}
          </div>
        </div>

        <div className="bb-price">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-base sm:text-lg font-bold text-[#111827]">
                {formatINR(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-[#64748B] line-through">
                  {formatINR(product.originalPrice)}
                </span>
              )}
            </div>
            {product.colors && product.colors.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {product.colors.map((color) => (
                  <span
                    key={color}
                    className="h-3 w-3 rounded-full border border-[#E5E7EB]"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            )}
          </div>

          {!sample && product.quickAddLimit && product.inStock ? (
            <button type="button" onClick={handleQuickAdd} disabled={atLimit}
              aria-label={atLimit ? "Stock limit reached" : `Add ${product.name} to cart`}
              className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-[#07246b] px-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-100 disabled:text-slate-500">
              {!atLimit && <Plus size={16} />}
              {atLimit ? "Limit reached" : "Add"}
            </button>
          ) : (
            <Link href={`/products/${product.slug}`} onPointerEnter={() => router.prefetch(`/products/${product.slug}`)} onTouchStart={() => router.prefetch(`/products/${product.slug}`)}
              className="grid min-h-11 place-items-center rounded-lg bg-slate-100 px-2 text-center text-sm font-semibold text-slate-800 hover:bg-slate-200">
              {product.inStock && !sample ? "Choose options" : "View details"}
            </Link>
          )}
        </div>
        {notice && <p role="alert" className="mt-2 text-sm text-red-700">{notice}</p>}
        {(!product.inStock || notice) && <a className="mt-2 text-sm font-semibold text-blue-700" href="#store-contact">Contact store</a>}
      </div>
    </HoverLiftCard>
  );
}
