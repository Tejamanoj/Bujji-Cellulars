"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from "lucide-react";
import { useAvailability } from "@/components/cart/availability";
import { useCart } from "@/components/cart/CartProvider";
import { formatINR } from "@/lib/utilities/cn";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function CartPage() {
  const {
    items,
    subtotal,
    couponCode,
    couponDiscount,
    couponPending,
    mounted,
    updateQuantity,
    removeItem,
    applyCouponState,
  } = useCart();

  const { checks, reload } = useAvailability(items);
  const [codeInput, setCodeInput] = useState(couponCode || "");
  const [couponError, setCouponError] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const effectiveDiscount = Math.min(couponDiscount, subtotal);
  const grandTotal = Math.max(0, subtotal - effectiveDiscount);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError("");
    if (!codeInput.trim()) {
      applyCouponState("", 0);
      return;
    }
    setApplyingCoupon(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: codeInput.trim(), subtotal }),
      });
      const data = (await res.json()) as {
        error?: string;
        coupon?: { code: string };
        discount?: number;
      };
      if (!res.ok) {
        setCouponError(data.error || "Invalid coupon code.");
        applyCouponState("", 0);
      } else if (data.coupon) {
        applyCouponState(data.coupon.code, data.discount || 0, subtotal);
      }
    } catch {
      setCouponError("Unable to validate coupon right now.");
    } finally {
      setApplyingCoupon(false);
    }
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-2xl bg-[#F4F6FA]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#E5E7EB] pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Your Bag
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#111827]">
          Shopping Cart
        </h1>
      </div>

      {items.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-[#2563EB] shadow-xs">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-[#111827]">
            Your cart is currently empty
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
            Explore our latest smartphones, accessories, and smart appliances.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/shop" size="lg">
              Browse Products
              <ArrowRight className="h-4 w-4" />
            </ButtonLink>
            <ButtonLink href="/repairs" variant="outline" size="lg">
              Book Mobile Repair
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Items List */}
          <div className="lg:col-span-8 space-y-4">
            {items.map((item, index) => (
              <div
                key={item.key}
                className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] p-2">
                    <Image
                      src={item.image || "/images/hero-smartphone.jpg"}
                      sizes="80px"
                      alt={item.name}
                      fill
                      className="object-contain p-1.5"
                    />
                  </div>

                  <div>
                    {item.slug ? (
                      <Link
                        href={`/products/${item.slug}`}
                        className="text-base font-semibold text-[#111827] hover:text-[#2563EB]"
                      >
                        {item.name}
                      </Link>
                    ) : (
                      <p className="text-base font-semibold text-[#111827]">
                        {item.name}
                      </p>
                    )}
                    {checks?.[index]?.error && <p role="alert" className="text-sm text-red-700">{checks[index].error}</p>}
                    {item.variantLabel && (
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {item.variantLabel}
                      </p>
                    )}
                    <p className="mt-1 text-sm font-semibold text-[#2563EB]">
                      {formatINR(item.unitPrice)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                  <div className="flex h-11 items-center rounded-lg border border-[#E5E7EB] bg-[#F4F6FA]">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.key, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="flex h-full w-11 items-center justify-center text-[#64748B] hover:text-[#111827] cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold text-[#111827]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.key, item.quantity + 1)}
                      disabled={!checks || item.quantity >= checks[index].limit}
                      aria-label="Increase quantity"
                      className="flex h-full w-11 items-center justify-center text-[#64748B] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="min-w-0 text-right text-base font-bold text-[#111827]">
                    {formatINR(item.unitPrice * item.quantity)}
                  </p>

                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    aria-label="Remove item"
                    className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Summary */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 sm:p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#111827]">
                Order summary
                <span className="ml-2 text-sm font-medium text-slate-500">
                  ({items.reduce((sum, item) => sum + item.quantity, 0)})
                </span>
              </h2>

              <form onSubmit={handleApplyCoupon} className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Apply Coupon Code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code"
                      className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white pl-9 pr-3 text-sm uppercase text-[#111827] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={applyingCoupon}
                    className="h-10"
                  >
                    Apply
                  </Button>
                </div>
                {couponError && (
                  <p className="text-xs font-medium text-red-600">{couponError}</p>
                )}
                {couponCode && effectiveDiscount > 0 && (
                  <p className="text-xs font-medium text-emerald-700">
                    Applied {couponCode}: -{formatINR(effectiveDiscount)}
                  </p>
                )}
              </form>

              <div className="space-y-2.5 border-t border-[#E5E7EB] pt-4 text-sm">
                <div className="flex justify-between text-[#64748B]">
                  <span>Subtotal</span>
                  <span className="font-medium text-[#111827]">
                    {formatINR(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Delivery Charges</span>
                  <span className="font-medium text-[#111827]">
                    At checkout
                  </span>
                </div>
                {effectiveDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Coupon Discount</span>
                    <span className="font-medium">
                      -{formatINR(effectiveDiscount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-base font-bold text-[#111827]">
                  <span>Total before delivery</span>
                  <span>{formatINR(grandTotal)}</span>
                </div>
              </div>

              {couponPending || applyingCoupon ? <p role="status">Checking your coupon…</p> :
              !checks || checks.some(c => c.error) ? (
                <button type="button" className="w-full rounded-xl bg-blue-50 p-3 text-blue-700" onClick={reload}>
                  {checks ? "Check stock again" : "Checking stock…"}
                </button>
              ) : <ButtonLink href="/checkout" size="lg" className="w-full">
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </ButtonLink>}
              <p className="text-center text-xs text-[#64748B]">
                Choose store pickup or delivery at checkout.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
