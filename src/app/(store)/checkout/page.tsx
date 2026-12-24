"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertCircle,
  CheckCircle2,
  Home,
  QrCode,
  ShieldCheck,
  Store,
  Upload,
} from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { formatINR } from "@/lib/utilities/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { OrderRecord, StoreSettingsRecord } from "@/types/domain";

export default function CheckoutPage() {
  const { items, subtotal, couponCode, couponDiscount, mounted, clearCart } =
    useCart();

  const [settings, setSettings] = useState<StoreSettingsRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<
    "HOME_DELIVERY" | "STORE_PICKUP"
  >("HOME_DELIVERY");

  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("Hyderabad");
  const [stateName, setStateName] = useState("Telangana");
  const [postalCode, setPostalCode] = useState("");

  const [upiReference, setUpiReference] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);

  const freeAbove = settings?.freeDeliveryAbove ?? 2000;
  const standardFee = settings?.standardDeliveryFee ?? 99;
  const deliveryFee =
    fulfillmentType === "STORE_PICKUP" || subtotal === 0 || subtotal >= freeAbove
      ? 0
      : standardFee;
  const effectiveDiscount = Math.min(couponDiscount, subtotal);
  const totalPayable = Math.max(0, subtotal - effectiveDiscount + deliveryFee);

  useEffect(() => {
    fetch("/api/orders")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: StoreSettingsRecord } | null) => {
        if (data?.settings) setSettings(data.settings);
      })
      .catch(() => {});

    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            user?: {
              name?: string;
              email?: string;
              phone?: string | null;
            } | null;
          } | null
        ) => {
          if (data?.user) {
            setCustomerName((v) => v || data.user?.name || "");
            setCustomerEmail((v) => v || data.user?.email || "");
            setCustomerPhone((v) => v || data.user?.phone || "");
          }
        }
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const upiId = settings?.upiId || "bujjicellulars@upi";
    const upiName = settings?.upiDisplayName || "Bujji Cellulars";
    const uri = `upi://pay?pa=${encodeURIComponent(
      upiId
    )}&pn=${encodeURIComponent(upiName)}&am=${totalPayable.toFixed(
      2
    )}&cu=INR&tn=${encodeURIComponent("Bujji Cellulars Order")}`;

    QRCode.toDataURL(uri, {
      width: 240,
      margin: 2,
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [settings, totalPayable]);

  const handleScreenshotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payments");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Failed to upload payment screenshot.");
      } else {
        setScreenshotUrl(data.url);
      }
    } catch {
      setError("Network error uploading screenshot.");
    } finally {
      setUploading(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        customerName,
        customerEmail,
        customerPhone,
        fulfillmentType,
        shippingAddress:
          fulfillmentType === "HOME_DELIVERY"
            ? {
                addressLine1,
                addressLine2: addressLine2 || undefined,
                city,
                state: stateName,
                postalCode,
              }
            : undefined,
        couponCode: couponCode || undefined,
        upiReference,
        screenshotUrl: screenshotUrl || undefined,
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          customizationId: i.customizationId,
          quantity: i.quantity,
        })),
      };

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        order?: OrderRecord;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setError(data.error || "Could not place order. Check all fields.");
        return;
      }

      setPlacedOrder(data.order);
      clearCart();
    } catch {
      setError("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-3xl bg-[#F4F6FA]" />
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div>
            <Badge variant="blue">Payment Pending Verification</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#111827]">
              Order Received!
            </h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Thank you, {placedOrder.customerName}. Your order{" "}
              <span className="font-mono font-semibold text-[#111827]">
                {placedOrder.orderNumber}
              </span>{" "}
              has been placed. Payment stays pending until our team verifies
              your UPI reference number.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-5 text-left space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Order Number</span>
              <span className="font-mono font-semibold text-[#111827]">
                {placedOrder.orderNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Total Amount</span>
              <span className="font-bold text-[#111827]">
                {formatINR(placedOrder.totalAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">UPI Reference (UTR)</span>
              <span className="font-mono font-medium text-[#2563EB]">
                {placedOrder.payment?.upiReference}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Payment Status</span>
              <span className="font-semibold text-amber-700">
                Pending Admin Verification
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <ButtonLink href="/account" size="lg">
              View My Orders
            </ButtonLink>
            <ButtonLink href="/shop" variant="outline" size="lg">
              Continue Shopping
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#111827]">
          No items in checkout
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Add products to your cart first.
        </p>
        <ButtonLink href="/shop" className="mt-6">
          Browse Shop
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#E5E7EB] pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Secure Checkout
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#111827]">
          Delivery &amp; UPI Payment
        </h1>
      </div>

      <form
        onSubmit={handlePlaceOrder}
        className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        {/* Left Form */}
        <div className="lg:col-span-7 space-y-6">
          {/* Contact */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#111827]">
              1. Customer Information
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98480 12345"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                Email Address
              </label>
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Fulfillment */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#111827]">
              2. Delivery or Store Pickup
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfillmentType("HOME_DELIVERY")}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left cursor-pointer ${
                  fulfillmentType === "HOME_DELIVERY"
                    ? "border-[#2563EB] bg-[#EFF6FF]/60 ring-1 ring-[#2563EB]"
                    : "border-[#E5E7EB] bg-white"
                }`}
              >
                <Home className="h-5 w-5 text-[#2563EB]" />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Home Delivery
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {subtotal >= freeAbove
                      ? "Free on this order"
                      : `${formatINR(standardFee)} flat fee`}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFulfillmentType("STORE_PICKUP")}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left cursor-pointer ${
                  fulfillmentType === "STORE_PICKUP"
                    ? "border-[#2563EB] bg-[#EFF6FF]/60 ring-1 ring-[#2563EB]"
                    : "border-[#E5E7EB] bg-white"
                }`}
              >
                <Store className="h-5 w-5 text-[#2563EB]" />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Store Pickup
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Free &bull; Ready at Electronic Plaza
                  </p>
                </div>
              </button>
            </div>

            {fulfillmentType === "HOME_DELIVERY" ? (
              <div className="space-y-3 pt-2">
                <input
                  type="text"
                  required
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="House / Flat No., Street, Landmark"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="text"
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Area / Colony (Optional)"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="State"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="PIN Code"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F4F6FA] p-4 text-sm text-[#64748B]">
                <p className="font-semibold text-[#111827]">
                  Pickup Location: Bujji Cellulars Flagship Store
                </p>
                <p className="mt-1">
                  {settings?.storeAddress ||
                    "Shop 12, Main Road, Electronic Plaza, Hyderabad, Telangana 500001"}
                </p>
              </div>
            )}
          </div>

          {/* UPI QR Payment */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-lg font-bold text-[#111827]">
                  3. UPI QR Payment
                </h2>
              </div>
              <Badge variant="blue">Manual Admin Verification</Badge>
            </div>

            <div className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-5 sm:grid-cols-12">
              <div className="sm:col-span-5 flex flex-col items-center">
                {qrDataUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrDataUrl}
                    alt="Bujji Cellulars UPI QR Code"
                    className="h-44 w-44 rounded-xl border border-[#E5E7EB] bg-white p-2 shadow-xs"
                  />
                ) : (
                  <div className="h-44 w-44 animate-pulse rounded-xl bg-white" />
                )}
              </div>

              <div className="sm:col-span-7 space-y-2 text-sm">
                <p className="font-semibold text-[#111827]">
                  Scan using GPay, PhonePe, Paytm, or BHIM
                </p>
                <p className="text-xs text-[#64748B]">
                  UPI ID:{" "}
                  <span className="font-mono font-semibold text-[#111827]">
                    {settings?.upiId || "bujjicellulars@upi"}
                  </span>
                </p>
                <p className="text-xs text-[#64748B]">
                  Exact Amount:{" "}
                  <span className="font-bold text-[#2563EB]">
                    {formatINR(totalPayable)}
                  </span>
                </p>
                <p className="pt-1 text-xs leading-relaxed text-[#64748B]">
                  After completing payment, enter your 12-digit UTR / transaction
                  reference below. Orders remain{" "}
                  <strong className="text-[#111827]">Pending</strong> until
                  verified by our admin team.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  UPI Transaction Reference / UTR *
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={upiReference}
                  onChange={(e) => setUpiReference(e.target.value)}
                  placeholder="e.g. UTR435912883901"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm font-mono focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Payment Screenshot (Optional)
                </label>
                <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/40 bg-[#F4F6FA] px-3 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF]">
                  <Upload className="h-4 w-4" />
                  {uploading
                    ? "Uploading..."
                    : screenshotUrl
                    ? "Screenshot Attached"
                    : "Upload Screenshot"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleScreenshotUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Right Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111827]">
                Order Summary
              </h2>
              <Link
                href="/cart"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Edit Cart
              </Link>
            </div>

            <div className="divide-y divide-[#E5E7EB] max-h-72 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#111827]">{item.name}</p>
                    <p className="text-xs text-[#64748B]">
                      Qty: {item.quantity}
                      {item.variantLabel ? ` · ${item.variantLabel}` : ""}
                    </p>
                  </div>
                  <span className="font-semibold text-[#111827]">
                    {formatINR(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#E5E7EB] pt-4 text-sm">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal</span>
                <span className="font-medium text-[#111827]">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#64748B]">
                <span>Delivery</span>
                <span className="font-medium text-[#111827]">
                  {deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}
                </span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon ({couponCode})</span>
                  <span>-{formatINR(effectiveDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-lg font-bold text-[#111827]">
                <span>Total Payable</span>
                <span>{formatINR(totalPayable)}</span>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={submitting}
              className="w-full"
            >
              {submitting ? "Placing Order..." : "Submit Order for Verification"}
            </Button>

            <div className="flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              Stock is deducted only when payment is verified.
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
