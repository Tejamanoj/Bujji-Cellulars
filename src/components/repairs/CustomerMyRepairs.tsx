"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Download,
  FileText,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import type { RepairBookingRecord } from "@/types/domain";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";

interface ShopInfo {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  merchantUpiId: string;
  merchantUpiName: string;
  upiEnabled: boolean;
}

const PAYMENT_STATUS_BADGE: Record<string, { label: string; tone: string }> = {
  UNPAID: { label: "Unpaid", tone: "bg-slate-100 text-slate-700" },
  PAYMENT_REQUESTED: { label: "Payment Pending", tone: "bg-amber-100 text-amber-800" },
  PENDING_VERIFICATION: { label: "Pending Verification", tone: "bg-blue-100 text-blue-800" },
  PARTIALLY_PAID: { label: "Partially Paid", tone: "bg-indigo-100 text-indigo-800" },
  PAID: { label: "Paid", tone: "bg-emerald-100 text-emerald-800" },
  REJECTED: { label: "Proof Rejected", tone: "bg-red-100 text-red-800" },
  REFUNDED: { label: "Refunded", tone: "bg-slate-100 text-slate-700" },
};

function formatIstDate(iso?: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isCompletedRepair(r: RepairBookingRecord) {
  return (
    r.status === "COMPLETED" ||
    r.status === "READY_FOR_PICKUP" ||
    r.status === "CANCELLED" ||
    (r.finalCost != null && r.finalCost > 0 && Boolean(r.paymentRequested))
  );
}

export function CustomerMyRepairs() {
  const [repairs, setRepairs] = useState<RepairBookingRecord[]>([]);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [tab, setTab] = useState<"ongoing" | "completed">("ongoing");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<"ONLINE_UPI" | "PAY_AT_STORE">("ONLINE_UPI");
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAmountId, setCopiedAmountId] = useState<string | null>(null);
  const [proofUrlMap, setProofUrlMap] = useState<Record<string, string>>({});
  const [utrMap, setUtrMap] = useState<Record<string, string>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [receiptRepair, setReceiptRepair] = useState<RepairBookingRecord | null>(null);

  const loadRepairs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/repairs/my", { cache: "no-store" });
      if (res.status === 401) {
        setUnauth(true);
        setRepairs([]);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { repairs: RepairBookingRecord[]; shop: ShopInfo };
      setUnauth(false);
      setRepairs(data.repairs || []);
      setShop(data.shop || null);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void loadRepairs(true).finally(() => setLoading(false));
    }, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !unauth) {
        void loadRepairs(true);
      }
    }, 30_000);
    const onVis = () => {
      if (document.visibilityState === "visible" && !unauth) {
        void loadRepairs(true);
      }
    };
    const onCreated = () => void loadRepairs(true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("bc-repair-created", onCreated);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("bc-repair-created", onCreated);
    };
  }, [loadRepairs, unauth]);

  const openPaymentPanel = async (repair: RepairBookingRecord, mode: "ONLINE_UPI" | "PAY_AT_STORE") => {
    setPayingId(repair.id);
    setPayMode(mode);
    setNotice("");
    const due = repair.remainingBalance ?? repair.finalCost ?? repair.estimatedCost ?? 0;
    if (mode === "ONLINE_UPI" && shop?.merchantUpiId && due > 0 && !qrMap[repair.id]) {
      const upiUrl = `upi://pay?pa=${encodeURIComponent(shop.merchantUpiId)}&pn=${encodeURIComponent(shop.merchantUpiName || "Bujji Cellulars")}&am=${due.toFixed(2)}&tn=${encodeURIComponent(repair.referenceNumber)}&cu=INR`;
      try {
        const dataUrl = await QRCode.toDataURL(upiUrl, { width: 200, margin: 1 });
        setQrMap((prev) => ({ ...prev, [repair.id]: dataUrl }));
      } catch {
        // Ignore QR generation error
      }
    }
  };

  const handleUploadProof = async (repairId: string, file: File) => {
    setUploadingId(repairId);
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payments");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setNotice(data.error || "Could not upload screenshot.");
        return;
      }
      setProofUrlMap((prev) => ({ ...prev, [repairId]: data.url }));
    } catch {
      setNotice("Network error while uploading screenshot.");
    } finally {
      setUploadingId(null);
    }
  };

  const handleSubmitPayment = async (repairId: string) => {
    setSubmittingId(repairId);
    setNotice("");
    try {
      const body =
        payMode === "PAY_AT_STORE"
          ? { mode: "PAY_AT_STORE" }
          : {
              mode: "ONLINE_UPI",
              screenshotUrl: proofUrlMap[repairId] || "",
              upiReference: utrMap[repairId] || undefined,
            };
      const res = await fetch(`/api/repairs/${repairId}/payment-proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Could not submit payment.");
        return;
      }
      setNotice(
        payMode === "PAY_AT_STORE"
          ? "Pay at Store selected. You can pay via UPI or Cash at the shop counter."
          : "Payment proof submitted for verification."
      );
      setPayingId(null);
      await loadRepairs(true);
    } catch {
      setNotice("Network error. Please try again.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDownloadReceipt = (r: RepairBookingRecord) => {
    const finalAmt = r.finalCost ?? r.estimatedCost ?? 0;
    const paidAmt = r.paidAmount ?? 0;
    const balance = r.remainingBalance ?? Math.max(0, finalAmt - paidAmt);
    const lines = [
      shop?.storeName || "Bujji Cellulars",
      shop?.storeAddress || "",
      shop?.storePhone || "",
      "----------------------------------------",
      `REPAIR PAYMENT RECEIPT`,
      `Repair ID: ${r.referenceNumber}`,
      `Device: ${r.mobileBrand} ${r.deviceModel}`,
      `Completion Date: ${formatIstDate(r.collectedAt || r.updatedAt)}`,
      `Work Performed: ${r.workPerformed || r.diagnosisNotes || r.issueDescription}`,
      r.warrantyInfo ? `Warranty: ${r.warrantyInfo}` : "",
      "----------------------------------------",
      `Final Amount: ${formatINR(finalAmt)}`,
      `Amount Paid: ${formatINR(paidAmt)}`,
      `Outstanding Balance: ${formatINR(balance)}`,
      `Payment Status: ${r.paymentStatus || "UNPAID"}`,
      ...(r.payments || []).map(
        (p) => `  - ${p.receiptNumber || "Payment"} | ${p.method} | ${formatINR(p.amount)}`
      ),
    ].filter(Boolean);
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.referenceNumber}-receipt.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const ongoing = repairs.filter((r) => !isCompletedRepair(r));
  const completed = repairs.filter(isCompletedRepair);
  const visible = tab === "ongoing" ? ongoing : completed;

  return (
    <section id="my-repairs" className="mt-10 rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            My Repairs
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#111827]">
            Track &amp; Pay for Repairs
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            View ongoing repairs, complete UPI or in-store payments, and download receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("ongoing")}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
              tab === "ongoing"
                ? "bg-[#2563EB] text-white"
                : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            Ongoing Repairs ({ongoing.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
              tab === "completed"
                ? "bg-[#2563EB] text-white"
                : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            Completed Repairs ({completed.length})
          </button>
          {!unauth && (
            <button
              type="button"
              onClick={() => void loadRepairs()}
              aria-label="Refresh repairs"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#64748B] hover:text-[#2563EB] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="mt-4 rounded-xl border border-[#2563EB]/20 bg-[#EFF6FF] px-4 py-3 text-sm font-medium text-[#1D4ED8]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-[#F4F6FA]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F4F6FA]" />
        </div>
      ) : unauth ? (
        <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-[#2563EB]" />
          <h3 className="mt-2 text-base font-bold text-[#111827]">
            Sign in to view your repairs
          </h3>
          <p className="mt-1 text-sm text-[#64748B]">
            Your ongoing repairs, completed repair bills, and payment receipts appear here after signing in.
          </p>
          <div className="mt-4">
            <Link
              href="/account?next=%2Frepairs%23my-repairs"
              className="inline-flex items-center rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Sign In to My Repairs
            </Link>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-8 text-center">
          <Wrench className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-2 text-sm font-semibold text-[#111827]">
            {tab === "ongoing" ? "No ongoing repairs" : "No completed repairs yet"}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {tab === "ongoing"
              ? "Book a repair using the form above whenever your device needs service."
              : "Completed repairs and payment receipts will appear here automatically."}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {visible.map((repair) => {
            if (tab === "ongoing") {
              return (
                <div
                  key={repair.id}
                  className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2563EB]">
                          {repair.referenceNumber}
                        </span>
                        <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
                          Repair Ongoing
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-lg font-bold text-[#111827]">
                        {repair.mobileBrand} {repair.deviceModel}
                      </h3>
                      <p className="mt-1 text-sm text-[#475569]">
                        <span className="font-semibold text-[#111827]">Issue: </span>
                        {repair.issueDescription}
                      </p>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Booked {formatIstDate(repair.createdAt)}
                    </p>
                  </div>
                </div>
              );
            }

            const pBadge =
              PAYMENT_STATUS_BADGE[repair.paymentStatus || "UNPAID"] ||
              PAYMENT_STATUS_BADGE.UNPAID;
            const finalAmt = repair.finalCost ?? repair.estimatedCost ?? 0;
            const paidAmt = repair.paidAmount ?? 0;
            const due = repair.remainingBalance ?? Math.max(0, finalAmt - paidAmt);
            const canPay =
              repair.status !== "CANCELLED" &&
              due > 0 &&
              repair.paymentStatus !== "PAID" &&
              repair.paymentStatus !== "PENDING_VERIFICATION";
            const canViewReceipt =
              repair.paymentStatus === "PAID" ||
              paidAmt > 0 ||
              (repair.payments && repair.payments.length > 0);

            return (
              <div
                key={repair.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#2563EB]">
                        {repair.referenceNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          repair.status === "CANCELLED"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {repair.status === "CANCELLED" ? "Cancelled" : "Repair Completed"}
                      </span>
                      {repair.status !== "CANCELLED" && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${pBadge.tone}`}
                        >
                          {pBadge.label}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-[#111827]">
                      {repair.mobileBrand} {repair.deviceModel}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Completed {formatIstDate(repair.collectedAt || repair.updatedAt)}
                    </p>
                  </div>
                </div>

                {repair.status === "CANCELLED" && repair.rejectionReason ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <span className="font-bold">Reason: </span>
                    {repair.rejectionReason}
                  </div>
                ) : (
                  <p className="text-sm text-[#334155]">
                    <span className="font-semibold text-[#111827]">Work Performed: </span>
                    {repair.workPerformed || repair.diagnosisNotes || repair.issueDescription}
                  </p>
                )}

                {repair.warrantyInfo && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Warranty: {repair.warrantyInfo}</span>
                  </div>
                )}

                {repair.status !== "CANCELLED" && (
                  <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                        Final Amount
                      </p>
                      <p className="text-sm font-bold text-[#111827]">
                        {formatINR(finalAmt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                        Paid
                      </p>
                      <p className="text-sm font-bold text-emerald-700">
                        {formatINR(paidAmt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                        Balance
                      </p>
                      <p className="text-sm font-bold text-[#2563EB]">
                        {formatINR(due)}
                      </p>
                    </div>
                  </div>
                )}

                {repair.paymentStatus === "PENDING_VERIFICATION" && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900">
                    Your UPI payment screenshot is submitted and awaiting store verification.
                  </div>
                )}

                {repair.paymentStatus === "REJECTED" && repair.paymentRejectionReason && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <span className="font-bold">Payment Proof Rejected: </span>
                    {repair.paymentRejectionReason}. Please upload a valid screenshot or pay at store.
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {canPay && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void openPaymentPanel(repair, "ONLINE_UPI")}
                      >
                        <Smartphone className="mr-1.5 h-4 w-4" />
                        Pay via UPI ({formatINR(due)})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void openPaymentPanel(repair, "PAY_AT_STORE")}
                      >
                        <Store className="mr-1.5 h-4 w-4" />
                        Pay at Store
                      </Button>
                    </>
                  )}
                  {canViewReceipt && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReceiptRepair(repair)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadReceipt(repair)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Receipt
                      </button>
                    </>
                  )}
                </div>

                {payingId === repair.id && canPay && (
                  <div className="rounded-2xl border border-[#2563EB]/30 bg-white p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#111827]">
                        {payMode === "ONLINE_UPI"
                          ? `Pay ${formatINR(due)} via UPI`
                          : "Pay at Store (UPI or Cash)"}
                      </h4>
                      <button
                        type="button"
                        onClick={() => setPayingId(null)}
                        className="p-1 text-[#64748B] hover:text-[#111827] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {payMode === "ONLINE_UPI" ? (
                      <div className="space-y-4">
                        <div className="flex flex-col items-center gap-3 rounded-xl bg-[#F8FAFC] p-4 sm:flex-row sm:items-start">
                          {qrMap[repair.id] && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={qrMap[repair.id]}
                              alt="UPI Payment QR"
                              className="h-36 w-36 rounded-xl border border-[#E5E7EB] bg-white p-1.5"
                            />
                          )}
                          <div className="flex-1 space-y-2.5 text-center sm:text-left">
                            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                              <code className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#111827]">
                                {shop?.merchantUpiId}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  if (shop?.merchantUpiId) {
                                    void navigator.clipboard.writeText(shop.merchantUpiId);
                                    setCopiedId(repair.id);
                                    setTimeout(() => setCopiedId(null), 2000);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#2563EB] cursor-pointer"
                              >
                                {copiedId === repair.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {copiedId === repair.id ? "Copied" : "Copy UPI ID"}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                              <span className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-bold text-[#111827]">
                                Amount: {formatINR(due)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(due.toFixed(2));
                                  setCopiedAmountId(repair.id);
                                  setTimeout(() => setCopiedAmountId(null), 2000);
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#2563EB] cursor-pointer"
                              >
                                {copiedAmountId === repair.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {copiedAmountId === repair.id ? "Copied" : "Copy Amount"}
                              </button>
                            </div>
                            <p className="text-xs text-[#64748B]">
                              Scan the QR code or copy the UPI ID and amount into any UPI app, then upload your payment screenshot below.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/40 bg-[#EFF6FF]/40 px-4 py-3 text-xs font-semibold text-[#2563EB]">
                            <Upload className="h-4 w-4" />
                            {uploadingId === repair.id
                              ? "Uploading..."
                              : proofUrlMap[repair.id]
                                ? "Screenshot Uploaded (Tap to replace)"
                                : "Upload Payment Screenshot (Required)"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadProof(repair.id, f);
                              }}
                            />
                          </label>

                          <input
                            type="text"
                            value={utrMap[repair.id] || ""}
                            onChange={(e) =>
                              setUtrMap((prev) => ({ ...prev, [repair.id]: e.target.value }))
                            }
                            placeholder="UTR / Transaction Reference (Optional)"
                            className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm"
                          />

                          <Button
                            type="button"
                            size="sm"
                            disabled={!proofUrlMap[repair.id] || submittingId === repair.id}
                            onClick={() => void handleSubmitPayment(repair.id)}
                          >
                            {submittingId === repair.id
                              ? "Submitting..."
                              : "Submit Payment Proof"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-xl bg-[#F8FAFC] p-4">
                        <p className="text-xs text-[#475569]">
                          Pay <span className="font-bold text-[#111827]">{formatINR(due)}</span> via{" "}
                          <span className="font-semibold">In-Store UPI or Cash</span> when collecting your device at Bujji Cellulars.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          disabled={submittingId === repair.id}
                          onClick={() => void handleSubmitPayment(repair.id)}
                        >
                          {submittingId === repair.id ? "Saving..." : "Confirm Pay at Store"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Printable & Downloadable Repair Receipt Modal */}
      {receiptRepair && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setReceiptRepair(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#111827]">
                  {shop?.storeName || "Bujji Cellulars"}
                </h3>
                {shop?.storeAddress && (
                  <p className="text-xs text-[#64748B]">{shop.storeAddress}</p>
                )}
                {shop?.storePhone && (
                  <p className="text-xs text-[#64748B]">{shop.storePhone}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReceiptRepair(null)}
                className="p-1 text-[#64748B] hover:text-[#111827] cursor-pointer print:hidden"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Repair ID</span>
                <span className="font-mono font-bold text-[#111827]">
                  {receiptRepair.referenceNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Device</span>
                <span className="font-semibold text-[#111827]">
                  {receiptRepair.mobileBrand} {receiptRepair.deviceModel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Completion Date</span>
                <span className="text-[#111827]">
                  {formatIstDate(receiptRepair.collectedAt || receiptRepair.updatedAt)}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#64748B]">Work Performed</p>
                <p className="text-xs text-[#111827]">
                  {receiptRepair.workPerformed ||
                    receiptRepair.diagnosisNotes ||
                    receiptRepair.issueDescription}
                </p>
              </div>
              {receiptRepair.warrantyInfo && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Warranty</span>
                  <span className="font-semibold text-emerald-700">
                    {receiptRepair.warrantyInfo}
                  </span>
                </div>
              )}

              <div className="border-t border-[#E5E7EB] pt-3 space-y-1.5">
                <div className="flex justify-between font-bold text-[#111827]">
                  <span>Final Amount</span>
                  <span>
                    {formatINR(receiptRepair.finalCost ?? receiptRepair.estimatedCost ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-emerald-700">
                  <span>Amount Paid</span>
                  <span>{formatINR(receiptRepair.paidAmount || 0)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-[#2563EB]">
                  <span>Outstanding Balance</span>
                  <span>{formatINR(receiptRepair.remainingBalance || 0)}</span>
                </div>
              </div>

              {receiptRepair.payments && receiptRepair.payments.length > 0 && (
                <div className="border-t border-[#E5E7EB] pt-3 space-y-1.5">
                  <p className="text-xs font-bold text-[#111827]">Verified Payments</p>
                  {receiptRepair.payments.map((p) => (
                    <div key={p.id} className="flex justify-between text-xs">
                      <span className="text-[#64748B]">
                        {p.receiptNumber || "Payment"} · {p.method} (
                        {p.paymentLocation === "ONLINE" ? "Online UPI" : "At Store"})
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {p.kind === "REFUND" ? "-" : ""}
                        {formatINR(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 print:hidden">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleDownloadReceipt(receiptRepair)}
              >
                <Download className="mr-1.5 h-4 w-4" />
                Download Receipt
              </Button>
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" />
                Print / Save PDF
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
