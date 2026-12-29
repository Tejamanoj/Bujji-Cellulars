"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Check,
  Copy,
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
import type { RepairBookingRecord, RepairStatus } from "@/types/domain";
import { formatINR } from "@/lib/utilities/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

interface ShopInfo {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  merchantUpiId: string;
  merchantUpiName: string;
  upiEnabled: boolean;
}

const TIMELINE_STEPS: { status: RepairStatus; label: string }[] = [
  { status: "BOOKING_RECEIVED", label: "Request Submitted" },
  { status: "DEVICE_RECEIVED", label: "Device Received" },
  { status: "DIAGNOSIS_IN_PROGRESS", label: "Diagnosis in Progress" },
  { status: "ESTIMATE_PROVIDED", label: "Estimate Provided" },
  { status: "AWAITING_CUSTOMER_APPROVAL", label: "Approved" },
  { status: "REPAIR_IN_PROGRESS", label: "Repair in Progress" },
  { status: "READY_FOR_PICKUP", label: "Ready for Pickup" },
  { status: "COMPLETED", label: "Device Collected" },
];

const PAYMENT_STATUS_BADGE: Record<string, { label: string; tone: string }> = {
  UNPAID: { label: "Unpaid", tone: "bg-slate-100 text-slate-700" },
  PAYMENT_REQUESTED: { label: "Payment Requested", tone: "bg-amber-100 text-amber-800" },
  PENDING_VERIFICATION: { label: "Pending Verification", tone: "bg-blue-100 text-blue-800" },
  PARTIALLY_PAID: { label: "Partially Paid", tone: "bg-indigo-100 text-indigo-800" },
  PAID: { label: "Paid", tone: "bg-emerald-100 text-emerald-800" },
  REJECTED: { label: "Proof Rejected", tone: "bg-red-100 text-red-800" },
  REFUNDED: { label: "Refunded", tone: "bg-slate-100 text-slate-700" },
};

function formatIst(iso?: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CustomerMyRepairs() {
  const [repairs, setRepairs] = useState<RepairBookingRecord[]>([]);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [tab, setTab] = useState<"ongoing" | "history">("ongoing");
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<"ONLINE_UPI" | "PAY_AT_STORE">("ONLINE_UPI");
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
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

  const openPaymentPanel = async (repair: RepairBookingRecord) => {
    setPayingId(repair.id);
    setPayMode("ONLINE_UPI");
    setNotice("");
    const due = repair.remainingBalance ?? repair.finalCost ?? repair.estimatedCost ?? 0;
    if (shop?.merchantUpiId && due > 0 && !qrMap[repair.id]) {
      const upiUrl = `upi://pay?pa=${encodeURIComponent(shop.merchantUpiId)}&pn=${encodeURIComponent(shop.merchantUpiName || "Bujji Cellulars")}&am=${due.toFixed(2)}&tn=${encodeURIComponent(repair.referenceNumber)}&cu=INR`;
      try {
        const dataUrl = await QRCode.toDataURL(upiUrl, { width: 220, margin: 1 });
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
          ? "Pay at Store preference saved. Please pay at the shop counter during pickup."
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

  const ongoing = repairs.filter((r) => r.status !== "COMPLETED" && r.status !== "CANCELLED");
  const history = repairs.filter((r) => r.status === "COMPLETED" || r.status === "CANCELLED");
  const visible = tab === "ongoing" ? ongoing : history;

  return (
    <section id="my-repairs" className="mt-10 rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            Customer Repair Portal
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#111827]">My Repairs</h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Track live repair progress, pay online via UPI or at store, and download repair receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("ongoing")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === "ongoing"
                ? "bg-[#2563EB] text-white"
                : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            Ongoing Repairs ({ongoing.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === "history"
                ? "bg-[#2563EB] text-white"
                : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            Repair History ({history.length})
          </button>
          {!unauth && (
            <button
              type="button"
              onClick={() => void loadRepairs()}
              aria-label="Refresh repairs"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#64748B] hover:text-[#2563EB] cursor-pointer"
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
          <div className="h-28 animate-pulse rounded-2xl bg-[#F4F6FA]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#F4F6FA]" />
        </div>
      ) : unauth ? (
        <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-[#2563EB]" />
          <h3 className="mt-2 text-base font-bold text-[#111827]">
            Sign in to view your repairs
          </h3>
          <p className="mt-1 text-sm text-[#64748B]">
            Your ongoing repair status, payment requests, and completed repair receipts appear here after signing in.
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
            {tab === "ongoing" ? "No ongoing repairs" : "No repair history yet"}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {tab === "ongoing"
              ? "Submit the repair booking form above whenever your device needs service."
              : "Completed or cancelled repairs will appear here automatically."}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {visible.map((repair) => {
            const pBadge = PAYMENT_STATUS_BADGE[repair.paymentStatus || "UNPAID"] || PAYMENT_STATUS_BADGE.UNPAID;
            const currentIdx = TIMELINE_STEPS.findIndex((s) => s.status === repair.status);
            const due = repair.remainingBalance ?? Math.max(0, (repair.finalCost ?? repair.estimatedCost ?? 0) - (repair.paidAmount ?? 0));
            const canPay =
              repair.status !== "CANCELLED" &&
              due > 0 &&
              repair.paymentStatus !== "PAID" &&
              repair.paymentStatus !== "PENDING_VERIFICATION" &&
              (repair.paymentRequested || repair.finalCost != null || repair.status === "READY_FOR_PICKUP");
            const upiUrl =
              shop?.merchantUpiId && due > 0
                ? `upi://pay?pa=${encodeURIComponent(shop.merchantUpiId)}&pn=${encodeURIComponent(shop.merchantUpiName || "Bujji Cellulars")}&am=${due.toFixed(2)}&tn=${encodeURIComponent(repair.referenceNumber)}&cu=INR`
                : "";
            const showDetails = tab === "ongoing" || Boolean(expandedHistory[repair.id]);

            return (
              <div
                key={repair.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#2563EB]">
                        {repair.referenceNumber}
                      </span>
                      <Badge variant={repair.status === "CANCELLED" ? "neutral" : "blue"}>
                        {repair.status.replace(/_/g, " ")}
                      </Badge>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pBadge.tone}`}>
                        {pBadge.label}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-[#111827]">
                      {repair.mobileBrand} {repair.deviceModel}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {repair.repairCategory.replace(/_/g, " ")} · Booked {formatIst(repair.createdAt)} · Updated {formatIst(repair.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {((repair.paidAmount || 0) > 0 || (repair.payments && repair.payments.length > 0) || repair.status === "COMPLETED") && (
                      <button
                        type="button"
                        onClick={() => setReceiptRepair(repair)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Receipt
                      </button>
                    )}
                    {tab === "history" && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistory((prev) => ({ ...prev, [repair.id]: !prev[repair.id] }))
                        }
                        className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#2563EB] cursor-pointer"
                      >
                        {showDetails ? "Hide Details" : "View Details"}
                      </button>
                    )}
                  </div>
                </div>

                {showDetails && (
                  <div className="mt-4 space-y-4 border-t border-[#E5E7EB] pt-4">
                    <p className="text-sm text-[#334155]">
                      <span className="font-semibold text-[#111827]">Reported Issue: </span>
                      {repair.issueDescription}
                    </p>

                    {repair.rejectionReason && repair.status === "CANCELLED" && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <span className="font-bold">Cancellation / Rejection Reason: </span>
                        {repair.rejectionReason}
                      </div>
                    )}

                    {repair.diagnosisNotes && (
                      <div className="rounded-xl bg-white p-3 text-xs text-[#475569] border border-[#E5E7EB]">
                        <span className="font-bold text-[#111827]">Diagnosis: </span>
                        {repair.diagnosisNotes}
                      </div>
                    )}

                    {repair.workPerformed && (
                      <div className="rounded-xl bg-white p-3 text-xs text-[#475569] border border-[#E5E7EB]">
                        <span className="font-bold text-[#111827]">Work Performed: </span>
                        {repair.workPerformed}
                      </div>
                    )}

                    {repair.warrantyInfo && (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Warranty: {repair.warrantyInfo}</span>
                      </div>
                    )}

                    {/* Cost & Payment Summary */}
                    <div className="grid gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:grid-cols-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-[#64748B]">Estimated</p>
                        <p className="text-sm font-bold text-[#111827]">
                          {repair.estimatedCost != null ? formatINR(repair.estimatedCost) : "Pending"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-[#64748B]">Final Amount</p>
                        <p className="text-sm font-bold text-[#111827]">
                          {repair.finalCost != null ? formatINR(repair.finalCost) : "Pending"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-[#64748B]">Paid</p>
                        <p className="text-sm font-bold text-emerald-700">
                          {formatINR(repair.paidAmount || 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-[#64748B]">Balance Due</p>
                        <p className="text-sm font-bold text-[#2563EB]">
                          {formatINR(due)}
                        </p>
                      </div>
                    </div>

                    {repair.expectedCompletionDate && (
                      <p className="text-xs text-[#475569]">
                        <span className="font-semibold text-[#111827]">Expected Completion: </span>
                        {repair.expectedCompletionDate}
                      </p>
                    )}

                    {/* 8-Stage Timeline */}
                    {repair.status !== "CANCELLED" && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {TIMELINE_STEPS.map((step, idx) => {
                          const done = currentIdx >= idx;
                          return (
                            <div
                              key={step.status}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                                done
                                  ? "border-[#2563EB]/30 bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                                  : "border-[#E5E7EB] bg-white text-[#64748B]"
                              }`}
                            >
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                                  done ? "bg-[#2563EB] text-white" : "bg-[#E5E7EB] text-[#64748B]"
                                }`}
                              >
                                {done ? "✓" : idx + 1}
                              </span>
                              <span className="truncate">{step.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {repair.paymentStatus === "PENDING_VERIFICATION" && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900">
                        Your UPI payment screenshot has been submitted and is awaiting store verification.
                      </div>
                    )}

                    {repair.paymentStatus === "REJECTED" && repair.paymentRejectionReason && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <span className="font-bold">Payment Proof Rejected: </span>
                        {repair.paymentRejectionReason}. Please upload a valid screenshot or choose Pay at Store.
                      </div>
                    )}

                    {canPay && payingId !== repair.id && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => void openPaymentPanel(repair)}>
                          Pay {formatINR(due)} Now
                        </Button>
                      </div>
                    )}

                    {payingId === repair.id && canPay && (
                      <div className="rounded-2xl border border-[#2563EB]/30 bg-white p-4 space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-[#111827]">
                            Pay {formatINR(due)} for {repair.referenceNumber}
                          </h4>
                          <button
                            type="button"
                            onClick={() => setPayingId(null)}
                            className="p-1 text-[#64748B] hover:text-[#111827] cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPayMode("ONLINE_UPI")}
                            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                              payMode === "ONLINE_UPI"
                                ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                                : "border-[#E5E7EB] text-[#64748B]"
                            }`}
                          >
                            <Smartphone className="h-4 w-4" />
                            Pay Online (UPI)
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayMode("PAY_AT_STORE")}
                            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                              payMode === "PAY_AT_STORE"
                                ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                                : "border-[#E5E7EB] text-[#64748B]"
                            }`}
                          >
                            <Store className="h-4 w-4" />
                            Pay at Store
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
                                  className="h-40 w-40 rounded-xl border border-[#E5E7EB] bg-white p-1.5"
                                />
                              )}
                              <div className="flex-1 space-y-2 text-center sm:text-left">
                                <p className="text-xs font-semibold text-[#111827]">
                                  Merchant UPI: <span className="font-mono text-[#2563EB]">{shop?.merchantUpiId}</span>
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  Pay exact amount <span className="font-bold text-[#111827]">{formatINR(due)}</span>, then upload your payment screenshot below.
                                </p>
                                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                                  {upiUrl && (
                                    <a
                                      href={upiUrl}
                                      className="inline-flex items-center rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                                    >
                                      Open UPI App
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (shop?.merchantUpiId) {
                                        void navigator.clipboard.writeText(shop.merchantUpiId);
                                        setCopiedId(repair.id);
                                        setTimeout(() => setCopiedId(null), 2000);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] cursor-pointer"
                                  >
                                    {copiedId === repair.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                    {copiedId === repair.id ? "Copied" : "Copy UPI ID"}
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <label className="block text-xs font-semibold text-[#111827] mb-1">
                                  Upload Payment Screenshot (Required)
                                </label>
                                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/40 bg-[#EFF6FF]/40 px-4 py-3 text-xs font-semibold text-[#2563EB]">
                                  <Upload className="h-4 w-4" />
                                  {uploadingId === repair.id
                                    ? "Uploading..."
                                    : proofUrlMap[repair.id]
                                      ? "Screenshot Uploaded (Tap to replace)"
                                      : "Select Payment Screenshot (JPG/PNG/WEBP)"}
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
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-[#111827] mb-1">
                                  UTR / Transaction Reference (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={utrMap[repair.id] || ""}
                                  onChange={(e) => setUtrMap((prev) => ({ ...prev, [repair.id]: e.target.value }))}
                                  placeholder="e.g. 432198765432"
                                  className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm"
                                />
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                disabled={!proofUrlMap[repair.id] || submittingId === repair.id}
                                onClick={() => void handleSubmitPayment(repair.id)}
                              >
                                {submittingId === repair.id ? "Submitting..." : "I Have Paid / Submit Proof"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3 rounded-xl bg-[#F8FAFC] p-4">
                            <p className="text-xs text-[#475569]">
                              Choose this option if you prefer to pay by Cash, UPI, or Card directly at Bujji Cellulars when collecting your device.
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Repair Receipt Modal */}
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
                <p className="text-xs text-[#64748B]">{shop?.storeAddress}</p>
                <p className="text-xs text-[#64748B]">{shop?.storePhone}</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptRepair(null)}
                className="p-1 text-[#64748B] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Repair Ticket</span>
                <span className="font-mono font-bold text-[#111827]">{receiptRepair.referenceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Device</span>
                <span className="font-semibold text-[#111827]">
                  {receiptRepair.mobileBrand} {receiptRepair.deviceModel}
                </span>
              </div>
              {receiptRepair.workPerformed && (
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Work Performed</p>
                  <p className="text-xs text-[#111827]">{receiptRepair.workPerformed}</p>
                </div>
              )}
              {receiptRepair.warrantyInfo && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Warranty</span>
                  <span className="font-semibold text-emerald-700">{receiptRepair.warrantyInfo}</span>
                </div>
              )}

              <div className="border-t border-[#E5E7EB] pt-3 space-y-1.5">
                {receiptRepair.partsCost != null && (
                  <div className="flex justify-between text-xs">
                    <span className="text-[#64748B]">Spare Parts</span>
                    <span>{formatINR(receiptRepair.partsCost)}</span>
                  </div>
                )}
                {receiptRepair.serviceCharge != null && (
                  <div className="flex justify-between text-xs">
                    <span className="text-[#64748B]">Service Charge</span>
                    <span>{formatINR(receiptRepair.serviceCharge)}</span>
                  </div>
                )}
                {receiptRepair.extraCharge != null && receiptRepair.extraCharge > 0 && (
                  <div className="flex justify-between text-xs">
                    <span className="text-[#64748B]">Extra Charges</span>
                    <span>{formatINR(receiptRepair.extraCharge)}</span>
                  </div>
                )}
                {receiptRepair.discountAmount != null && receiptRepair.discountAmount > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatINR(receiptRepair.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#111827] pt-1">
                  <span>Final Amount</span>
                  <span>{formatINR(receiptRepair.finalCost ?? receiptRepair.estimatedCost ?? 0)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-emerald-700">
                  <span>Total Paid</span>
                  <span>{formatINR(receiptRepair.paidAmount || 0)}</span>
                </div>
              </div>

              {receiptRepair.payments && receiptRepair.payments.length > 0 && (
                <div className="border-t border-[#E5E7EB] pt-3">
                  <p className="text-xs font-bold text-[#111827] mb-2">Payments Recorded</p>
                  <div className="space-y-1.5">
                    {receiptRepair.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs">
                        <span className="text-[#64748B]">
                          {p.receiptNumber || "Payment"} · {p.method} ({p.paymentLocation || "AT_STORE"})
                        </span>
                        <span className="font-semibold text-[#111827]">
                          {p.kind === "REFUND" ? "-" : ""}{formatINR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 print:hidden">
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" />
                Print Receipt
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
