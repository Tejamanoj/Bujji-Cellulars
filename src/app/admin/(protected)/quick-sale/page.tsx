"use client";

import { discountProblem } from "@/lib/payment-rules";
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Printer,
  ReceiptIndianRupee,
  Search,
  Share2,
  Trash2,
} from "lucide-react";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useProductList } from "@/components/admin/useProductList";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";

interface CartLine {
  key: string;
  variantId?: string;
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}

interface CompletedSale {
  billNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  totalAmount: number;
  createdAt: string;
  items: { productName: string; quantity: number; unitPrice: number; totalPrice: number }[];
}

export default function QuickSalePage() {
  const { data, loading, refresh, error: loadError } = useProductList();
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "UPI" | "CARD_AT_STORE">("CASH");
  const [discount, setDiscount] = useState("0");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<CompletedSale | null>(null);
  const [saleKey, setSaleKey] = useState(() => `qs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const matchingProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.products || []).flatMap(p => {
      const available = p.stockQuantity - (p.reservedQuantity ?? 0);
      if (!p.isActive || p.isDemo || p.slug.startsWith("demo-") || available <= 0) return [];
      return (p.variants.length ? p.variants : [undefined]).flatMap(v => {
        const standard = p.variants.length === 1 && v?.name === "Standard";
        const stock = v && !standard ? Math.min(available, v.stockQuantity) : available;
        const name = v ? p.name + " · " + v.name : p.name;
        if (stock <= 0 || ![name, p.brand, p.model, v?.sku, v?.colorName, v?.storageOrSpec]
          .some(value => value?.toLowerCase().includes(q))) return [];
        return [{ key: JSON.stringify([p.id, v?.id]), productId: p.id, variantId: v?.id,
          name, unitPrice: v?.priceOverride ?? p.sellingPrice, quantity: 1, maxStock: Math.min(100, stock) }];
      });
    });
  }, [data, search]);

  const addLine = (option: CartLine) => {
    setError("");
    setLines(prev => {
      const existing = prev.find(l => l.key === option.key);
      if (!existing) return [...prev, option];
      return prev.map(l => l.key === option.key
        ? { ...l, quantity: Math.min(option.maxStock, l.quantity + 1) } : l);
    });
  };

  const overLimit = lines.some(line => {
    const product = data?.products.find(p => p.id === line.productId);
    const requested = lines.filter(l => l.productId === line.productId).reduce((sum, l) => sum + l.quantity, 0);
    return !product || requested > product.stockQuantity - (product.reservedQuantity ?? 0);
  });
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const discountNum = Number(discount);
  const discountError = discountProblem(subtotal, discountNum);
  const total = Math.max(0, subtotal - discountNum);

  const handleCompleteSale = async () => {
    if (lines.length === 0 || overLimit || saving || discountError) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/quick-sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: saleKey,
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          paymentMethod,
          discount: discountNum,
          items: lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
          })),
        }),
      });
      const body = (await res.json()) as { sale?: CompletedSale; error?: string };
      if (!res.ok || !body.sale) {
        setError(body.error || "Could not complete sale.");
        return;
      }
      setReceipt(body.sale);
      setLines([]);
      setDiscount("0");
      setCustomerName("");
      setCustomerPhone("");
      setSaleKey(`qs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      await refresh();
    } catch {
      setError("Could not confirm this change. Check the latest records before retrying.");
    } finally {
      setSaving(false);
    }
  };

  const buildWhatsAppUrl = (s: CompletedSale) => {
    const itemsText = s.items
      .map((i) => `• ${i.productName} x${i.quantity} = ₹${i.totalPrice}`)
      .join("\n");
    const msg = `Bujji Cellulars — Payment Receipt (Non-GST Bill)\nBill: ${s.billNumber}\n${itemsText}\nDiscount: ₹${s.discount}\nTotal Paid (${s.paymentMethod.replace(/_/g, " ")}): ₹${s.totalAmount}\nThank you for shopping with us!`;
    const cleanPhone = (s.customerPhone || "").replace(/\D/g, "");
    const target = cleanPhone.length >= 10 ? `91${cleanPhone.slice(-10)}` : "";
    return `https://wa.me/${target}?text=${encodeURIComponent(msg)}`;
  };

  if (!loading && loadError && !receipt) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="bb-admin bb-quick-sale space-y-6">
      <div className="print:hidden">
        <h1 className="text-2xl font-bold text-[#111827] flex items-center gap-2">
          <ReceiptIndianRupee className="h-6 w-6 text-[#2563EB]" />
          Quick sale
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Record physical shop sales in seconds. Stock updates automatically.
        </p>
      </div>

      {/* Printable Non-GST Receipt */}
      {receipt && (
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-700 print:hidden">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-bold">Sale Completed! Bill {receipt.billNumber}</span>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] p-5 space-y-3">
            <div className="text-center border-b border-[#E5E7EB] pb-3">
              <p className="text-lg font-bold text-[#111827]">Bujji Cellulars</p>
              <p className="text-xs font-semibold text-[#64748B]">
                Payment Receipt (Non-GST Bill)
              </p>
              <p className="text-xs font-mono text-[#2563EB] mt-1">{receipt.billNumber}</p>
            </div>
            {receipt.customerName && (
              <p className="text-xs text-[#64748B]">
                Customer: <strong className="text-[#111827]">{receipt.customerName}</strong>{" "}
                {receipt.customerPhone || ""}
              </p>
            )}
            <div className="divide-y divide-[#E5E7EB] text-sm">
              {receipt.items.map((i, idx) => (
                <div key={idx} className="flex justify-between py-2">
                  <span>{i.productName} × {i.quantity}</span>
                  <span className="font-semibold">{formatINR(i.totalPrice)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-[#E5E7EB] pt-3 text-sm space-y-1">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal</span>
                <span>{formatINR(receipt.subtotal)}</span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-[#64748B]">
                  <span>Discount</span>
                  <span>−{formatINR(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#111827]">
                <span>Total Paid ({receipt.paymentMethod.replace(/_/g, " ")})</span>
                <span>{formatINR(receipt.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 print:hidden">
            <Button type="button" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </Button>
            <a
              href={buildWhatsAppUrl(receipt)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-700"
            >
              <Share2 className="h-4 w-4" />
              Share on WhatsApp
            </a>
            <Button type="button" variant="outline" onClick={() => setReceipt(null)}>
              New Sale
            </Button>
          </div>
        </div>
      )}

      {/* Search & Pick Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:hidden">
        <div className="lg:col-span-7 rounded-3xl border border-[#E5E7EB] bg-white p-5 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search phone or accessory..."
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] pl-10 pr-3 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid max-h-[60vh] overflow-y-auto grid-cols-1 gap-2 sm:grid-cols-2">
            {matchingProducts.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => addLine(p)}
                className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] p-3 text-left transition hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <p className="break-words text-sm font-semibold text-[#111827]">{p.name}</p>
                  <p className="text-xs text-[#64748B]">{p.maxStock} available per bill</p>
                </div>
                <span className="shrink-0 text-sm font-bold text-[#2563EB]">
                  {formatINR(p.unitPrice)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Bill Summary */}
        <div className="lg:col-span-5 rounded-3xl border border-[#E5E7EB] bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-[#111827]">Bill details · {lines.length} lines</h2>

          {lines.length === 0 ? (
            <p className="rounded-xl bg-[#F4F6FA] p-4 text-sm text-[#64748B]">
              Tap any product on the left to add it to this bill.
            </p>
          ) : (
            <div className="space-y-3">
              {lines.map((l) => (
                <div key={l.key} className="rounded-xl border border-[#E5E7EB] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#111827] break-words">{l.name}</p>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                      className="text-red-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label>
                      <span className="text-[#64748B]">Qty (max {l.maxStock})</span>
                      <input
                        type="number"
                        min={1}
                        max={l.maxStock}
                        value={l.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) =>
                              x.key === l.key
                                ? { ...x, quantity: Math.max(1, Math.min(l.maxStock, Math.floor(Number(e.target.value)) || 1)) }
                                : x
                            )
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] px-2"
                      />
                    </label>
                    <label>
                      <span className="text-[#64748B]">Price (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={l.unitPrice}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) =>
                              x.key === l.key
                                ? { ...x, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                                : x
                            )
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] px-2"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {(["CASH", "UPI", "CARD_AT_STORE"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
                className={`h-10 rounded-xl border text-xs font-bold cursor-pointer ${
                  paymentMethod === m
                    ? "border-[#2563EB] bg-[#2563EB] text-white"
                    : "border-[#E5E7EB] bg-white text-[#111827]"
                }`}
              >
                {m === "CARD_AT_STORE" ? "Card" : m}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name (optional)"
              className="h-10 rounded-xl border border-[#E5E7EB] px-3"
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="h-10 rounded-xl border border-[#E5E7EB] px-3"
            />
          </div>

          <label className="block text-xs">
            <span className="font-semibold text-[#111827]">Discount (₹)</span>
            <input
              type="number"
              min={0}
              max={subtotal}
              step="0.01"
              aria-invalid={!!discountError}
              aria-describedby={discountError ? "discount-error" : undefined}
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E5E7EB] px-3"
            />
          </label>
          {discountError && <p id="discount-error" role="alert" className="text-sm text-red-700">{discountError}</p>}

          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-lg font-bold text-[#111827]">
            <span>Total</span>
            <span>{discountError ? "—" : formatINR(total)}</span>
          </div>

          {overLimit && <p role="alert" className="text-sm text-red-700">The combined quantity exceeds available stock. Reduce the quantity before billing.</p>}
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={saving || overLimit || !!discountError || lines.length === 0}
            onClick={() => void handleCompleteSale()}
          >
            {saving ? "Saving Sale..." : "Complete Sale & Get Receipt"}
          </Button>
        </div>
      </div>
    </div>
  );
}
