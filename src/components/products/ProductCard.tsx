"use client";

import Image from "next/image";
import Link from "next/link";
import { Star, ShoppingBag, Plus } from "lucide-react";
import type { ProductSummary } from "@/types/store";
import { formatINR } from "@/lib/utilities/cn";
import { optimizeCloudinaryUrl } from "@/lib/utilities/cloudinary-url";
import { HoverLiftCard } from "@/components/ui/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { useCart } from "@/components/cart/CartProvider";

interface ProductCardProps {
  product: ProductSummary;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addItem } = useCart();

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(
          ((product.originalPrice - product.price) / product.originalPrice) * 100
        )
      : null;

  const handleQuickAdd = () => {
    if (!product.inStock) return;
    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.image,
      unitPrice: product.price,
      quantity: 1,
      maxStock: 10,
    });
  };

  return (
    <HoverLiftCard className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-shadow duration-200 hover:shadow-lg hover:shadow-[#111827]/5">
      <Link
        href={`/products/${product.slug}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#F4F6FA] p-5"
      >
        <div className="absolute left-3.5 top-3.5 z-10 flex flex-wrap items-center gap-1.5">
          {!product.inStock && (
            <Badge variant="neutral">Out of Stock</Badge>
          )}
          {product.inStock && product.badge && (
            <Badge variant="blue">{product.badge}</Badge>
          )}
          {product.inStock && discountPercent && (
            <Badge variant="success">{discountPercent}% off</Badge>
          )}
        </div>

        <Image
          src={optimizeCloudinaryUrl(product.image, 480)}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="object-contain p-5 transition-transform duration-300 group-hover:scale-105"
        />
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
            <span className="font-medium uppercase tracking-wide">
              {product.brand}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-[#111827]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {product.rating.toFixed(1)}
            </span>
          </div>

          <Link href={`/products/${product.slug}`}>
            <h3 className="mt-1.5 line-clamp-1 text-base font-semibold text-[#111827] transition-colors group-hover:text-[#2563EB]">
              {product.name}
            </h3>
          </Link>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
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

        <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3.5">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#111827]">
                {formatINR(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-[#64748B] line-through">
                  {formatINR(product.originalPrice)}
                </span>
              )}
            </div>
            {product.colors && product.colors.length > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5">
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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={!product.inStock}
              title={product.inStock ? "Add to cart" : "Out of stock"}
              aria-label={`Add ${product.name} to cart`}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F6FA] text-[#111827] transition-colors hover:bg-[#2563EB] hover:text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
            <Link
              href={`/products/${product.slug}`}
              aria-label={`View ${product.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <ShoppingBag className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </HoverLiftCard>
  );
}
