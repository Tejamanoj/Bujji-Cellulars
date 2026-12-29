"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import type { ProductRecord } from "@/types/domain";
import { toSummary } from "@/lib/data/product-summary";
import { formatINR } from "@/lib/utilities/cn";
import { optimizeCloudinaryUrl } from "@/lib/utilities/cloudinary-url";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAvailability } from "@/components/cart/availability";
import { useCart } from "@/components/cart/CartProvider";
import { savePendingCartAction } from "@/lib/security/safe-redirect";
import { ProductCard } from "@/components/products/ProductCard";

interface ProductDetailClientProps {
  product: ProductRecord;
  related: ProductRecord[];
}

export function ProductDetailClient({
  product,
  related,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { items, addItem, isAuthenticated, showNotice } = useCart();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants.find(v => v.stockQuantity > 0)?.id ?? product.variants[0]?.id ?? ""
  );
  const [quantity, setQuantity] = useState(1);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const activePrice = selectedVariant?.priceOverride ?? product.sellingPrice;
  const effectiveStock = selectedVariant
    ? Math.min(product.stockQuantity, selectedVariant.stockQuantity)
    : product.stockQuantity;
  const [stockError, setStockError] = useState("");
  const probe = useMemo(() => [{
    key: "probe", productId: product.id, variantId: selectedVariantId || undefined,
    image: "", name: product.name, quantity: 1, unitPrice: activePrice, maxStock: effectiveStock,
  }, ...items.filter(i => i.productId === product.id && (i.variantId || "") !== selectedVariantId)],
  [items, product.id, product.name, selectedVariantId, activePrice, effectiveStock]);
  const { checks, reload } = useAvailability(probe);
  const inCart = items.find(i => i.productId === product.id && (i.variantId || "") === selectedVariantId)?.quantity ?? 0;
  const left = Math.max(0, (checks?.[0].limit ?? 0) - inCart);
  const sample = product.isDemo || product.slug.startsWith("demo-");
  const isAvailable = !sample && left > 0;

  const discountPercent =
    product.originalPrice && product.originalPrice > activePrice
      ? Math.round(
          ((product.originalPrice - activePrice) / product.originalPrice) * 100
        )
      : null;

  const handleAddToCart = async (redirectCheckout = false) => {
    if (!isAvailable || quantity > left) return;
    const item = {
      productId: product.id,
      variantId: selectedVariant?.id,
      variantLabel: selectedVariant?.name,
      slug: product.slug,
      name: product.name,
      image: product.images[0]?.url || "/images/hero-smartphone.jpg",
      unitPrice: activePrice,
      quantity,
      maxStock: effectiveStock,
    };
    if (!isAuthenticated) {
      savePendingCartAction({ ...item, redirectCheckout });
      showNotice("Please sign in to continue.");
      const target = redirectCheckout ? "/checkout" : `/products/${product.slug}`;
      router.push(`/account?next=${encodeURIComponent(target)}`);
      return;
    }
    const error = await addItem(item);
    setStockError(error);
    if (error) { reload(); return; }
    setQuantity(1);
    if (redirectCheckout) {
      router.push("/checkout");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href={`/shop?category=${product.categorySlug}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {product.category}
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:gap-12 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="bb-photos lg:col-span-6">
          <div className="bc-gallery relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-8">
            <Image
              src={optimizeCloudinaryUrl(
                product.images[selectedImageIdx]?.url ||
                  "/images/hero-smartphone.jpg",
                960
              )}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-contain p-6"
            />
          </div>

          {product.images.length > 1 && (
            <div className="bb-thumbs">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  aria-pressed={idx === selectedImageIdx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`relative h-20 w-20 overflow-hidden rounded-xl border bg-[#F4F6FA] p-2 cursor-pointer ${
                    idx === selectedImageIdx
                      ? "border-[#2563EB] ring-2 ring-[#2563EB]/20"
                      : "border-[#E5E7EB]"
                  }`}
                >
                  <Image
                    src={optimizeCloudinaryUrl(img.url, 160)}
                    alt={img.altText || product.name}
                    fill
                    sizes="80px"
                    className="object-contain p-1"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info & Purchase */}
        <div className="bb-buy lg:col-span-6 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="blue">{product.brand}</Badge>
              <Badge variant="neutral">Model: {product.model}</Badge>
              {sample ? <Badge variant="neutral">Sample listing · Not for sale</Badge> : isAvailable ? (
                <Badge variant="success">
                  {left <= product.lowStockThreshold
                    ? `Low Stock (${left} left)`
                    : `In Stock (${left} available)`}
                </Badge>
              ) : (
                <Badge variant="neutral">{!checks ? "Checking stock…" : checks[0].error || "Cart limit reached"}</Badge>
              )}
            </div>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#111827]">
              {product.name}
            </h1>

{product.rating > 0 && (            <div className="mt-2 flex items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1 font-semibold text-[#111827]">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {product.rating.toFixed(1)}
              </span>
              <span className="text-[#64748B]">
                ({product.reviews.length} reviews)
              </span>
            </div>)}
          </div>

          {/* Pricing */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-[#111827]">
                {formatINR(activePrice)}
              </span>
              {product.originalPrice && (
                <span className="text-base text-[#64748B] line-through">
                  {formatINR(product.originalPrice)}
                </span>
              )}
              {discountPercent && (
                <Badge variant="success">Save {discountPercent}%</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Delivery options are shown at checkout.
            </p>
          </div>

          <p className="text-sm leading-relaxed text-[#64748B]">
            {product.description}
          </p>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Select Variant / Color
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {product.variants.map((variant) => {
                  const selected = variant.id === selectedVariantId;
                  return (
                    <button
                      key={variant.id}
                      aria-pressed={selected}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setQuantity(1); setStockError("");
                      }}
                      className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        selected
                          ? "border-[#2563EB] bg-[#EFF6FF]/60 ring-1 ring-[#2563EB]"
                          : "border-[#E5E7EB] bg-white hover:border-[#2563EB]/40"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {variant.colorHex && (
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-[#E5E7EB]"
                            style={{ backgroundColor: variant.colorHex }}
                          />
                        )}
                        <div>
                          <p className="text-sm font-medium text-[#111827]">
                            {variant.name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {!selected ? "Select to check stock" : !checks ? "Checking stock…"
                              : checks[0].error || (left ? `${left} available to add` : "Cart limit reached")}
                          </p>
                        </div>
                      </div>
                      {variant.priceOverride && (
                        <span className="text-sm font-semibold text-[#111827]">
                          {formatINR(variant.priceOverride)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {sample ? <a className="text-blue-700" href="#store-contact">Ask the store about availability</a> : <>
          {/* Quantity & Actions */}
          <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 pt-1">
            <div className="col-span-full flex h-12 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
                className="flex h-full w-10 items-center justify-center text-[#64748B] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-semibold text-[#111827]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) => Math.min(left || 1, q + 1))
                }
                disabled={!isAvailable || quantity >= left}
                aria-label="Increase quantity"
                className="flex h-full w-10 items-center justify-center text-[#64748B] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="lg"
              variant="outline"
              disabled={!isAvailable || quantity > left}
              onClick={() => handleAddToCart(false)}
              className="flex-1 sm:flex-none"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Cart
            </Button>

            <Button
              size="lg"
              variant="primary"
              disabled={!isAvailable || quantity > left}
              onClick={() => handleAddToCart(true)}
              className="flex-1"
            >
              <Zap className="h-4 w-4" />
              Buy Now
            </Button>
          </div>

          {checks && !isAvailable && <a href="#store-contact" className="mr-4 text-sm font-semibold text-blue-700">Contact store</a>}
          {isAvailable && quantity > left && <p role="alert" className="text-sm text-red-700">Reduce the quantity to {left} or less.</p>}
          {isAvailable && quantity === left && <p className="text-sm text-slate-600">Maximum available to add: {left}</p>}
          {stockError && <p role="alert" className="text-sm text-red-700">{stockError}</p>}
          {checks && !isAvailable && <button type="button" className="text-sm font-semibold text-blue-700"
            onClick={() => { setStockError(""); reload(); }}>Check stock again</button>}
          </>}
          {/* Warranty & Delivery Assurance */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-5 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-xl bg-[#F4F6FA] p-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
              <div>
                <p className="text-xs font-semibold text-[#111827]">
                  Warranty
                </p>
                <p className="text-xs text-[#64748B]">{product.warrantyInfo}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl bg-[#F4F6FA] p-3.5">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
              <div>
                <p className="text-xs font-semibold text-[#111827]">
                  Delivery &amp; Pickup
                </p>
                <p className="text-xs text-[#64748B]">
                  Choose delivery or store pickup at checkout.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Reviews */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-[#E5E7EB] bg-white p-6">
          <h2 className="text-lg font-bold text-[#111827]">
            Key specifications
          </h2>
          <dl className="bb-specs">
            {Object.entries(product.specifications).map(([key, val]) => (
              <div
                key={key}
                className="grid grid-cols-3 gap-4 py-3 text-sm"
              >
                <dt className="font-medium text-[#64748B]">
                  {key.replace(/_/g, " ")}
                </dt>
                <dd className="col-span-2 font-medium text-[#111827]">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-6">
          <h2 className="text-lg font-bold text-[#111827]">
            Customer Reviews
          </h2>
          {product.reviews.length === 0 ? (
            <p className="mt-4 text-sm text-[#64748B]">
              No reviews yet.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {product.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#111827]">
                      {rev.author}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#111827]">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {rev.rating}.0
                    </span>
                  </div>
                  {rev.title && (
                    <p className="mt-1 text-xs font-semibold text-[#2563EB]">
                      {rev.title}
                    </p>
                  )}
                  <p className="mt-1.5 text-sm text-[#64748B]">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 flex items-center gap-2 text-xs text-[#64748B]">
            <CheckCircle2 className="h-4 w-4 text-[#2563EB]" />
            Verified Bujji Cellulars store quality check
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <div className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
            Related Products
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={toSummary(item)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
