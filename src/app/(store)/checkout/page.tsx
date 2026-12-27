"use client";
import { codProblem, paymentWindowMs } from "@/lib/payment-rules";
import { usePaymentClock } from "@/components/usePaymentClock";
import LocationPicker from "@/components/customer/LocationPicker";

import { contactErrors, phoneDigits, useFieldChecks, addressErrors } from "@/components/fieldChecks";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { checkLines, useAvailability, retry } from "@/components/cart/availability";
import { useCart } from "@/components/cart/CartProvider";
import { formatINR } from "@/lib/utilities/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { OrderRecord, StoreSettingsRecord } from "@/types/domain";

const blank = {
  fullName: "", phone: "", addressLine1: "", addressLine2: "",
  city: "", state: "", postalCode: "", label: "Home",
};
type Saved = Omit<typeof blank, "addressLine2"> & {
  id: string; isDefault: boolean; addressLine2: string | null;
};
type Place = { city: string; state: string };

function deliveryFrom(row: Saved) {
  return { ...row, addressLine2: row.addressLine2 ?? "" };
}

type UpiAppChoice = "gpay" | "phonepe" | "paytm" | "bhim" | "other" | "qr";

const UPI_APPS: { id: UpiAppChoice; label: string; badge: string }[] = [
  { id: "gpay", label: "Google Pay", badge: "GPay" },
  { id: "phonepe", label: "PhonePe", badge: "Pe" },
  { id: "paytm", label: "Paytm", badge: "Paytm" },
  { id: "bhim", label: "BHIM", badge: "BHIM" },
  { id: "other", label: "Other UPI Apps", badge: "UPI" },
  { id: "qr", label: "Scan UPI QR", badge: "QR" },
];

function buildUpiIntent(
  app: UpiAppChoice,
  upiId: string,
  upiName: string,
  amount: number,
  note: string
): string {
  const q = `pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    upiName
  )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  switch (app) {
    case "gpay":
      return `tez://upi/pay?${q}`;
    case "phonepe":
      return `phonepe://pay?${q}`;
    case "paytm":
      return `paytmmp://pay?${q}`;
    case "bhim":
      return `bhim://upi/pay?${q}`;
    default:
      return `upi://pay?${q}`;
  }
}

export default function CheckoutPage() {
  const { items, subtotal, couponCode, couponDiscount, couponPending, checkoutKey, mounted, clearCart } =
    useCart();

  const placing = useRef(false);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [settings, setSettings] = useState<StoreSettingsRecord | null>(null);
  const [profile, setProfile] = useState({ fullName: "", phone: "" });
  const [pickup, setPickup] = useState({ fullName: "", phone: "" });
  const [customerEmail, setCustomerEmail] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<
    "HOME_DELIVERY" | "STORE_PICKUP"
  >("HOME_DELIVERY");

  const [paymentMethod, setPaymentMethod] = useState<"UPI_QR" | "CASH_ON_DELIVERY">(
    "UPI_QR"
  );
  const [upiApp, setUpiApp] = useState<UpiAppChoice>("gpay");

  const [saved, setSaved] = useState<Saved[]>([]);
  const [selected, select] = useState("");
  const [draft, setDraft] = useState(blank);
  const [available, setAvailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [lookup, setLookup] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [hint, setHint] = useState("");
  const touched = useRef(false);
  const manual = useRef({ city: false, state: false });
  const delivery = fulfillmentType === "HOME_DELIVERY";
  const { addressLine1, addressLine2, city, state: stateName, postalCode } = draft;
  const { fullName: customerName, phone: customerPhone } = delivery ? draft : pickup;

  function change(values: Partial<typeof blank>) {
    touched.current = true;
    setDraft(old => ({ ...old, ...values }));
    setMessage("");
  }

  function choose(id: string) {
    const row = saved.find(entry => entry.id === id);
    select(id);
    setLookup("");
    setHint("");
    setPlaces([]);
    change(row ? deliveryFrom(row) : { ...blank, ...profile });
  }

  const { checks, reload } = useAvailability(items);
  const fields = useFieldChecks({
    ...contactErrors(customerName, customerPhone, customerEmail),
    ...(delivery ? addressErrors(draft) : {}),
  });

  async function saveAddress() {
    if (saving || !fields.validate()) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", address: draft }),
      });
      const data = await res.json();
      if (!res.ok) { setMessage(data.error || "Check the address fields."); return; }
      const rows: Saved[] = data.addresses;
      const added = rows.find(row => row.id === data.savedId);
      setSaved(rows);
      if (added) select(added.id);
      setMessage("Address saved to your account.");
    } catch {
      setMessage("Could not confirm the save. Check My addresses before retrying.");
    } finally { setSaving(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/account/addresses", { cache: "no-store", signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const { addresses }: { addresses: Saved[] } = await res.json();
        if (signal.aborted) return;
        setAvailable(true);
        setSaved(addresses);
        const first = addresses.find(row => row.isDefault) ?? addresses[0];
        if (first && !touched.current) {
          touched.current = true;
          select(first.id);
          setDraft(deliveryFrom(first));
        }
      })
      .catch(() => {
        if (!signal.aborted) setMessage("Saved addresses unavailable. Enter your delivery details below.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(lookup)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/account/pin?pin=" + lookup, { signal: controller.signal });
        const options: Place[] = res.ok ? await res.json() : [];
        if (controller.signal.aborted) return;
        if (!options.length) throw new Error();
        setPlaces(options);
        setHint("Check your town and state before ordering.");
        const flags = { ...manual.current };
        setDraft(old => old.postalCode !== lookup ? old : {
          ...old,
          city: !flags.city && options.length === 1 ? options[0].city : old.city,
          state: !flags.state && options.every(p => p.state === options[0].state) ? options[0].state : old.state,
        });
      } catch {
        if (!controller.signal.aborted) setHint("Enter your town and state manually.");
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookup]);

  // Step 2 (UPI only, after pending order created)
  const [pendingOrder, setPendingOrder] = useState<OrderRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [upiReference, setUpiReference] = useState("");
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [previewLocalUrl, setPreviewLocalUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const deadline = pendingOrder && !proofSubmitted ? Date.parse(pendingOrder.createdAt) + paymentWindowMs : 0;
  const paymentNow = usePaymentClock(deadline);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [codPlacedOrder, setCodPlacedOrder] = useState<OrderRecord | null>(null);

  const upiEnabled = settings?.upiEnabled !== false;
  const codEnabled = settings?.codEnabled !== false;
  const freeAbove = settings?.freeDeliveryAbove ?? 2000;
  const standardFee = settings?.standardDeliveryFee ?? 99;
  const deliveryFee =
    fulfillmentType === "STORE_PICKUP" || subtotal === 0 || subtotal >= freeAbove
      ? 0
      : standardFee;
  const codCharge =
    paymentMethod === "CASH_ON_DELIVERY" ? Number(settings?.codFee ?? 0) : 0;
  const effectiveDiscount = Math.min(couponDiscount, subtotal);
  const totalPayable = Math.max(
    0,
    subtotal - effectiveDiscount + deliveryFee + codCharge
  );

  const codTotal = Math.max(0, subtotal - effectiveDiscount + deliveryFee + Number(settings?.codFee ?? 0));
  const codReason = codProblem(codTotal, Number(settings?.maxCodAmount ?? 25000),
    settings?.codEligibleLocations,
    delivery && (!settings?.codEligibleLocations?.trim() || (postalCode.length === 6 && city.trim()))
      ? { postalCode, city } : undefined);
  const codIssue = paymentMethod === "CASH_ON_DELIVERY" && !!codReason;

  useEffect(() => {
    fetch("/api/orders", { cache: "no-store", signal: AbortSignal.timeout(15000) })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: StoreSettingsRecord } | null) => {
        if (!data?.settings) throw new Error("Settings unavailable");
        if (data.settings) {
          setSettings(data.settings);
          if (data.settings.upiEnabled === false && data.settings.codEnabled !== false) {
            setPaymentMethod("CASH_ON_DELIVERY");
          }
        }
      })
      .catch(() => setSettingsFailed(true));

    fetch("/api/account/repair-contact", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            contact?: {
              name?: string;
              email?: string;
              phone?: string | null;
            } | null;
          } | null
        ) => {
          if (data?.contact) {
            const contact = { fullName: data.contact.name || "", phone: data.contact.phone || "" };
            setProfile(contact);
            setPickup(old => ({ fullName: old.fullName || contact.fullName, phone: old.phone || contact.phone }));
            if (!touched.current) setDraft(old => ({ ...old, ...contact }));
            setCustomerEmail(v => v || data.contact?.email || "");
          }
        }
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pendingOrder) return;
    const upiId = pendingOrder.paymentUpiId || settings?.upiId || "bujjicellulars@upi";
    const upiName = pendingOrder.paymentUpiName || settings?.upiDisplayName || "Bujji Cellulars";
    const uri = buildUpiIntent(
      "qr",
      upiId,
      upiName,
      pendingOrder.totalAmount,
      `Order ${pendingOrder.orderNumber}`
    );
    QRCode.toDataURL(uri, {
      width: 240,
      margin: 2,
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [pendingOrder, settings]);

  const handleCopyUpi = async (upiId: string) => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Fallback ignored silently
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || submitting || placing.current || !checkoutKey || !settings || couponPending) return;
    if (!fields.validate() || codIssue) return;
    setError("");
    placing.current = true;
    setSubmitting(true);
    try {
      const latest = await checkLines(items).catch(() => null);
      if (!latest) { setError(retry); return; }
      if (latest.some(c => c.error)) {
        reload();
        setError("Stock has changed. Review the items in your cart.");
        return;
      }
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutKey, expectedTotal: totalPayable,
          customerName,
          customerEmail,
          customerPhone: phoneDigits(customerPhone),
          fulfillmentType,
          paymentMethod,
          shippingAddress:
            fulfillmentType === "HOME_DELIVERY"
              ? { addressLine1, addressLine2, city, state: stateName, postalCode }
              : undefined,
          couponCode: couponCode || undefined,
          items: items.map((i) => ({
            customizationId: i.customizationId,
            productId: i.customizationId ? undefined : i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = (await res.json()) as { order?: OrderRecord; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || "Could not place order. Please review your details.");
        return;
      }

      clearCart();
      if (paymentMethod === "CASH_ON_DELIVERY") {
        setCodPlacedOrder(data.order);
      } else {
        setPendingOrder(data.order);
      }
    } catch {
      setError("Could not confirm your order. Check My Orders before retrying.");
    } finally {
      placing.current = false;
      setSubmitting(false);
    }
  };

  const handleScreenshotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setUploadError("Only JPG, JPEG, PNG, or WEBP images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Screenshot must be 5 MB or smaller.");
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreviewLocalUrl(localPreview);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payments");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setScreenshotUrl("");
        setUploadError(
          data.error || "Upload failed. Please sign in and retry."
        );
      } else {
        setScreenshotUrl(data.url);
      }
    } catch {
      setScreenshotUrl("");
      setUploadError("Network error during upload. Please retry.");
    } finally {
      setUploading(false);
    }
  };

  const handleClearScreenshot = () => {
    setScreenshotUrl("");
    setPreviewLocalUrl("");
    setUploadError("");
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOrder || !screenshotUrl) return;
    setError("");
    setSubmittingProof(true);
    try {
      const res = await fetch(`/api/orders/${pendingOrder.id}/payment-proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screenshotUrl,
          upiReference: upiReference.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not submit payment proof.");
        return;
      }
      setProofSubmitted(true);
    } catch {
      setError("Network error submitting payment proof. Please retry.");
    } finally {
      setSubmittingProof(false);
    }
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <div className="h-96 animate-pulse rounded-3xl bg-[#F4F6FA]" />
      </div>
    );
  }

  // COD Confirmation Screen
  if (codPlacedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-[#111827]">
            Order Placed (Cash on Delivery)
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Your order{" "}
            <span className="font-mono font-semibold text-[#111827]">
              {codPlacedOrder.orderNumber}
            </span>{" "}
            is confirmed. Please keep{" "}
            <strong className="text-[#111827]">
              {formatINR(codPlacedOrder.totalAmount)}
            </strong>{" "}
            ready upon delivery.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Badge variant="success">Order Status: Order Placed</Badge>
            <Badge variant="neutral">Payment Status: COD Pending</Badge>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/account" variant="primary" size="md">
              View My Orders
            </ButtonLink>
            <ButtonLink href="/shop" variant="secondary" size="md">
              Continue Shopping
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  // UPI Proof Submitted Confirmation
  if (pendingOrder && proofSubmitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
            <ShieldCheck className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-[#111827]">
            Payment Proof Submitted
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Order{" "}
            <span className="font-mono font-semibold text-[#111827]">
              {pendingOrder.orderNumber}
            </span>{" "}
            for{" "}
            <strong className="text-[#111827]">
              {formatINR(pendingOrder.totalAmount)}
            </strong>{" "}
            has been submitted. Your order will be confirmed once our team
            verifies the credit in our bank account.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge variant="blue">Payment: Pending Verification</Badge>
            <Badge variant="neutral">Order: Awaiting Payment Verification</Badge>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/account" variant="primary" size="md">
              Track in My Orders
            </ButtonLink>
            <ButtonLink href="/shop" variant="secondary" size="md">
              Continue Shopping
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  // Step 2: UPI Payment & Mandatory Screenshot Proof
  if (pendingOrder) {
    if (paymentNow >= deadline && !submittingProof) {
      return <div role="alert" className="mx-auto max-w-xl space-y-3 px-5 py-12">
        <h1 className="text-xl font-bold">Payment window closed</h1>
        <p>Do not pay again. If you paid, contact the store with your receipt and order number {pendingOrder.orderNumber}.</p>
        <Link href="/account" className="text-blue-700 underline">Check My Orders</Link>
      </div>;
    }
    const upiId = pendingOrder.paymentUpiId || settings?.upiId || "bujjicellulars@upi";
    const upiName = pendingOrder.paymentUpiName || settings?.upiDisplayName || "Bujji Cellulars";
    const intentUrl = buildUpiIntent(
      upiApp,
      upiId,
      upiName,
      pendingOrder.totalAmount,
      `Order ${pendingOrder.orderNumber}`
    );

    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <p className="text-xs font-mono font-semibold text-[#2563EB]">
                Order Reserved: {pendingOrder.orderNumber}
              </p>
              <p className="text-sm text-amber-800">
                Submit proof within 30 minutes, by {new Date(deadline).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST.
              </p>
              <h1 className="mt-1 text-2xl font-bold text-[#111827]">
                Complete UPI Payment
              </h1>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#64748B]">Exact Amount Payable</p>
              <p className="text-2xl font-bold text-[#2563EB]">
                {formatINR(pendingOrder.totalAmount)}
              </p>
            </div>
          </div>

          {/* Choose UPI App */}
          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              1. Open Your UPI App or Scan QR
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {UPI_APPS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setUpiApp(app.id)}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-sm font-semibold transition cursor-pointer ${
                    upiApp === app.id
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                      : "border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F4F6FA]"
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F6FA] text-[10px] font-bold text-[#111827]">
                    {app.badge}
                  </span>
                  <span className="truncate">{app.label}</span>
                </button>
              ))}
            </div>

            {upiApp !== "qr" && (
              <a
                href={intentUrl}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
              >
                <Smartphone className="h-4 w-4" />
                Open {UPI_APPS.find((a) => a.id === upiApp)?.label} ({formatINR(pendingOrder.totalAmount)})
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              If your app does not open automatically, scan the QR code below or copy the UPI ID.
            </p>
          </div>

          {/* QR Code & Copy UPI ID */}
          <div className="flex flex-col items-center gap-5 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-5 sm:flex-row">
            {qrDataUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrDataUrl}
                alt="UPI Payment QR Code"
                className="h-44 w-44 rounded-xl border border-[#E5E7EB] bg-white p-2"
              />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white">
                <QrCode className="h-10 w-10 text-[#64748B]" />
              </div>
            )}
            <div className="space-y-2.5 text-center sm:text-left">
              <p className="text-xs font-semibold text-[#64748B]">
                Merchant Name: <span className="text-[#111827]">{upiName}</span>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <code className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-mono text-sm font-semibold text-[#111827]">
                  {upiId}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyUpi(upiId)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy UPI ID
                    </>
                  )}
                </button>
              </div>
              {settings?.paymentInstructions && (
                <p className="text-xs text-[#64748B]">
                  {settings.paymentInstructions}
                </p>
              )}
            </div>
          </div>

          {/* Mandatory Screenshot Upload Form */}
          <form onSubmit={handleSubmitProof} className="space-y-4 border-t border-[#E5E7EB] pt-5">
            <div className="rounded-xl border border-[#2563EB]/25 bg-[#EFF6FF] p-3.5 text-xs text-[#111827]">
              <strong>Notice:</strong> Please upload your successful payment
              screenshot. Your order will be confirmed after payment verification.
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                Upload Payment Screenshot <span className="text-red-600">* (Required)</span>
              </label>

              {previewLocalUrl ? (
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewLocalUrl}
                    alt="Payment screenshot preview"
                    className="h-24 w-24 rounded-xl border border-[#E5E7EB] object-cover"
                  />
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-[#111827]">
                      {uploading
                        ? "Uploading securely..."
                        : screenshotUrl
                        ? "Screenshot uploaded cleanly."
                        : "Upload incomplete."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-medium text-[#111827] hover:bg-gray-50">
                        <RefreshCw className="h-3.5 w-3.5" />
                        Replace
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleScreenshotUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleClearScreenshot}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#E5E7EB] bg-[#F4F6FA] p-6 text-center transition hover:border-[#2563EB]">
                  <Upload className="h-6 w-6 text-[#2563EB]" />
                  <span className="text-sm font-semibold text-[#111827]">
                    {uploading ? "Uploading..." : "Select screenshot from gallery"}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    JPG, JPEG, PNG, or WEBP &middot; Max 5 MB
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleScreenshotUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              )}

              {uploadError && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {uploadError}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                UTR / Transaction Reference Number{" "}
                <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <input
                type="text"
                value={upiReference}
                onChange={(e) => setUpiReference(e.target.value)}
                placeholder="12-digit UTR number from your UPI receipt"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 font-mono text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={!screenshotUrl || uploading || submittingProof}
              className="w-full"
            >
              {submittingProof
                ? "Submitting proof..."
                : "I Have Paid / Submit Payment Proof"}
            </Button>

            <p className="text-center text-xs text-[#64748B]">
              You can also submit proof before the deadline in{" "}
              <Link href="/account" className="font-semibold text-[#2563EB] hover:underline">
                My Orders
              </Link>
              .
            </p>
          </form>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#111827]">Your cart is empty</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Add products before proceeding to checkout.
        </p>
        <div className="mt-6">
          <ButtonLink href="/shop" variant="primary" size="md">
            Browse Products
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (!settings || (!upiEnabled && !codEnabled) || !checkoutKey) {
    return <div className="mx-auto max-w-lg px-5 py-14" role="status">
      {!settingsFailed && !settings ? "Checking delivery and payment options…" : <>
        <p>Checkout is temporarily unavailable. Your cart has been kept.</p>
        <button type="button" className="mt-4 font-semibold text-blue-700" onClick={() => window.location.reload()}>Try again</button>
      </>}
    </div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Secure Checkout
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#111827]">
          Delivery &amp; Payment
        </h1>
      </div>

      <form
        noValidate onSubmit={handlePlaceOrder}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        {/* Left: Form */}
        <div className="lg:col-span-7 space-y-6">
          {/* Customer Details */}
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">
              1. Customer Information
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0"><input {...fields.props("fullName")}
                required aria-label="Full name"
                placeholder="Full Name"
                value={customerName}
                disabled={saving}
                onChange={e => delivery ? change({ fullName: e.target.value }) : setPickup({ ...pickup, fullName: e.target.value })}
                className="aria-invalid:border-red-600 w-full h-11 rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />{fields.note("fullName")}</div>
              <div className="min-w-0"><input {...fields.props("phone")}
                required aria-label="Mobile number"
                placeholder="Mobile Number"
                value={customerPhone}
                disabled={saving}
                onChange={e => delivery ? change({ phone: e.target.value }) : setPickup({ ...pickup, phone: e.target.value })}
                className="aria-invalid:border-red-600 w-full h-11 rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />{fields.note("phone")}</div>
              <div className="sm:col-span-2"><input {...fields.props("email")}
                required aria-label="Email"
                type="email"
                placeholder="Email Address"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="aria-invalid:border-red-600 w-full h-11 rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none sm:col-span-2"
              />{fields.note("email")}</div>
            </div>
          </div>

          {/* Fulfillment */}
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">
              2. Fulfillment Option
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfillmentType("HOME_DELIVERY")}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  fulfillmentType === "HOME_DELIVERY"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[#E5E7EB] hover:bg-[#F4F6FA]"
                }`}
              >
                <Home className="h-5 w-5 text-[#2563EB]" />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Home Delivery
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {subtotal >= freeAbove ? "Free delivery" : `${formatINR(standardFee)} standard`}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentType("STORE_PICKUP")}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  fulfillmentType === "STORE_PICKUP"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[#E5E7EB] hover:bg-[#F4F6FA]"
                }`}
              >
                <Store className="h-5 w-5 text-[#2563EB]" />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Store Pickup
                  </p>
                  <p className="text-xs text-[#64748B]">Free pickup in-store</p>
                </div>
              </button>
            </div>

            {fulfillmentType === "HOME_DELIVERY" && (
              <fieldset disabled={saving || submitting} className="min-w-0 space-y-4">
                <legend className="font-semibold">Delivery address</legend>
                {saved.length > 0 && (
                  <label className="block text-sm">Choose an address
                    <select className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-base"
                      value={selected} onChange={e => choose(e.target.value)}>
                      {saved.map(row => <option key={row.id} value={row.id}>
                        {row.label}{row.isDefault ? " (default)" : ""} · {row.addressLine1}, {row.city} {row.postalCode}
                      </option>)}
                      <option value="">+ New address</option>
                    </select>
                  </label>
                )}
                {selected && <p className="text-sm text-slate-600">
                  Deliver to {customerName} · {customerPhone}. Edits apply to this order only.
                </p>}
                <LocationPicker key={selected || "new"} apply={({ city, state, postalCode, locality }) => {
                  setLookup(""); setPlaces([]); setHint("");
                  change({ city, state, postalCode, addressLine2: addressLine2 || locality });
                }} />
                <div className="grid min-w-0 gap-3 text-sm sm:grid-cols-2 [&_input]:mt-1 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-gray-200 [&_input]:p-3 [&_input]:text-base">
                  <label className="sm:col-span-2">House number and street
                    <input {...fields.props("addressLine1")} required minLength={4} maxLength={200} autoComplete="shipping address-line1"
                      value={addressLine1} onChange={e => change({ addressLine1: e.target.value })} />{fields.note("addressLine1")}
                  </label>
                  <label className="sm:col-span-2">Area or landmark (optional)
                    <input {...fields.props("addressLine2")} maxLength={200} autoComplete="shipping address-line2"
                      value={addressLine2} onChange={e => change({ addressLine2: e.target.value })} />{fields.note("addressLine2")}
                  </label>
                  <label>PIN code
                    <input {...fields.props("postalCode")} required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6}
                      autoComplete="shipping postal-code" value={postalCode} onChange={e => {
                        const pin = e.target.value.replace(/\D/g, "");
                        if (pin === postalCode) return;
                        manual.current = { city: false, state: false };
                        setPlaces([]); setHint(""); setLookup(pin);
                        change({ postalCode: pin, city: "", state: "" });
                      }} />{fields.note("postalCode")}
                  </label>
                  {places.length > 1 && <label>Post office (optional)
                    <select className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-base"
                      value="" onChange={e => { if (e.target.value) change(places[Number(e.target.value)]); }}>
                      <option value="">Choose location</option>
                      {places.map((p, i) => <option key={i} value={i}>{p.city}, {p.state}</option>)}
                    </select>
                  </label>}
                  {hint && <p role="status" className="text-slate-600 sm:col-span-2">{hint}</p>}
                  <label>Village, town or city
                    <input {...fields.props("city")} required minLength={2} maxLength={100} value={city}
                      onChange={e => { manual.current.city = true; change({ city: e.target.value }); }} />{fields.note("city")}
                  </label>
                  <label>State or union territory
                    <input {...fields.props("state")} required minLength={2} maxLength={100} value={stateName}
                      onChange={e => { manual.current.state = true; change({ state: e.target.value }); }} />{fields.note("state")}
                  </label>
                </div>
                {!selected && available && <div className="flex flex-wrap items-center gap-3">
                  <select aria-label="Address label" className="rounded-xl border border-gray-200 p-3"
                    value={draft.label} onChange={e => change({ label: e.target.value })}>
                    <option>Home</option><option>Work</option><option>Other</option>
                  </select>
                  <button type="button" className="rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-700"
                    onClick={saveAddress}>{saving ? "Saving…" : "Save address"}</button>
                </div>}
                {message && <p role="status" className="text-sm">{message}</p>}
              </fieldset>
            )}
          </div>

          {/* Payment Method Selection */}
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">
              3. Payment Method
            </h2>
            <div className="space-y-3">
              {upiEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod("UPI_QR")}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                    paymentMethod === "UPI_QR"
                      ? "border-[#2563EB] bg-[#EFF6FF]"
                      : "border-[#E5E7EB] hover:bg-[#F4F6FA]"
                  }`}
                >
                  <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      UPI Payment (GPay, PhonePe, Paytm, BHIM, QR)
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Pay directly via any UPI app or QR code, then upload your
                      payment screenshot in the next step.
                    </p>
                  </div>
                </button>
              )}

              {codEnabled && (
                <button
                  type="button"
                  disabled={!!codReason}
                  onClick={() => setPaymentMethod("CASH_ON_DELIVERY")}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                    paymentMethod === "CASH_ON_DELIVERY"
                      ? "border-[#2563EB] bg-[#EFF6FF]"
                      : "border-[#E5E7EB] hover:bg-[#F4F6FA]"
                  }`}
                >
                  <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      Cash on Delivery (COD)
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Pay cash when your order arrives
                      {Number(settings?.codFee ?? 0) > 0
                        ? ` (+${formatINR(Number(settings?.codFee ?? 0))} COD fee)`
                        : " (No extra COD fee)"}. Up to{" "}
                      {formatINR(Number(settings?.maxCodAmount ?? 25000))}.
                    </p>
                    {codReason && <p className="mt-1 text-sm text-red-700">{codReason}</p>}
                  </div>
                </button>
              )}
            </div>

            {paymentMethod === "UPI_QR" && (
              <p className="text-xs text-[#64748B]">
                We never ask for your UPI PIN, OTP, card number, or CVV.
              </p>
            )}
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">
              Order Summary ({items.length})
            </h2>
            <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
              {items.map((item, index) => (
                <div
                  key={`${item.productId}-${item.variantId || "base"}`}
                  className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white p-2.5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image || "/images/hero-smartphone.jpg"}
                    alt={item.name}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs font-semibold text-[#111827]">
                      {item.name}
                      {checks?.[index]?.error && <span role="alert" className="block text-red-700">{checks[index].error}</span>}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Qty: {item.quantity}
                    </p>
                  </div>
                  <p className="text-xs font-bold text-[#111827]">
                    {formatINR(item.unitPrice * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#E5E7EB] pt-4 text-sm">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({couponCode})</span>
                  <span>−{formatINR(effectiveDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#64748B]">
                <span>Delivery</span>
                <span>{deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}</span>
              </div>
              {codCharge > 0 && (
                <div className="flex justify-between text-[#64748B]">
                  <span>COD Charge</span>
                  <span>{formatINR(codCharge)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-base font-bold text-[#111827]">
                <span>Total Payable</span>
                <span className="text-[#2563EB]">{formatINR(totalPayable)}</span>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {checks?.some(c => c.error) && <div className="flex flex-wrap justify-between text-sm font-semibold text-blue-700">
              <Link href="/cart">Review cart</Link><button type="button" onClick={reload}>Check stock again</button>
            </div>}
            {couponPending && <p role="status">Checking your coupon…</p>}
            {codIssue && <p role="alert" className="text-sm text-red-700">{codReason}</p>}
            <Button
              type="submit"
              size="lg"
              disabled={couponPending || submitting || saving || !checks || checks.some(c => !!c.error) || codIssue}
              className="w-full"
            >
              {submitting
                ? "Processing..."
                : paymentMethod === "CASH_ON_DELIVERY"
                ? `Place COD Order (${formatINR(totalPayable)})`
                : `Continue to UPI Payment (${formatINR(totalPayable)})`}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
