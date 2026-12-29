"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  MessageCircle,
  Phone,
  Plus,
  X,
  ZoomIn,
} from "lucide-react";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { RepairStatus } from "@/types/domain";

const REPAIR_STATUSES: RepairStatus[] = [
  "BOOKING_RECEIVED",
  "DEVICE_RECEIVED",
  "DIAGNOSIS_IN_PROGRESS",
  "ESTIMATE_PROVIDED",
  "AWAITING_CUSTOMER_APPROVAL",
  "REPAIR_IN_PROGRESS",
  "READY_FOR_PICKUP",
  "COMPLETED",
  "CANCELLED",
];

export default function AdminRepairsPage() {
  const [jobSearch, setJobSearch] = useState("");
  const { data, loading, refresh, error: loadError } = useAdminState("repairs");
  const [statusMap, setStatusMap] = useState<Record<string, RepairStatus>>({});
  const [diagMap, setDiagMap] = useState<Record<string, string>>({});
  const [workMap, setWorkMap] = useState<Record<string, string>>({});
  const [warrantyMap, setWarrantyMap] = useState<Record<string, string>>({});
  const [expectedDateMap, setExpectedDateMap] = useState<Record<string, string>>({});
  const [estMap, setEstMap] = useState<Record<string, string>>({});
  const [partsMap, setPartsMap] = useState<Record<string, string>>({});
  const [serviceMap, setServiceMap] = useState<Record<string, string>>({});
  const [extraMap, setExtraMap] = useState<Record<string, string>>({});
  const [discountMap, setDiscountMap] = useState<Record<string, string>>({});
  const [finalMap, setFinalMap] = useState<Record<string, string>>({});
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [filterTab, setFilterTab] = useState<
    "ALL" | "NEW" | "ONGOING" | "READY" | "PENDING_PAY" | "COMPLETED"
  >("ALL");
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [brokenProofIds, setBrokenProofIds] = useState<Record<string, boolean>>({});
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkIn, setWalkIn] = useState({
    customerName: "",
    customerPhone: "",
    mobileBrand: "",
    deviceModel: "",
    repairCategory: "DISPLAY_REPLACEMENT",
    issueDescription: "",
    estimatedCost: "",
    advanceAmount: "0",
    advanceMethod: "CASH" as "CASH" | "UPI" | "CARD_AT_STORE",
  });
  const [payAmountMap, setPayAmountMap] = useState<Record<string, string>>({});
  const [payMethodMap, setPayMethodMap] = useState<Record<string, "CASH" | "UPI" | "CARD_AT_STORE" | "OTHER">>({});

  const walkInKey = useRef("");
  const handleAddWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/admin/repairs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...walkIn,
        idempotencyKey: (walkInKey.current ||= crypto.randomUUID()),
        estimatedCost: walkIn.estimatedCost ? Number(walkIn.estimatedCost) : undefined,
        advanceAmount: Number(walkIn.advanceAmount) || 0,
      }),
    });
    if (res.ok) {
      walkInKey.current = "";
      setShowWalkIn(false);
      setWalkIn({
        customerName: "",
        customerPhone: "",
        mobileBrand: "",
        deviceModel: "",
        repairCategory: "DISPLAY_REPLACEMENT",
        issueDescription: "",
        estimatedCost: "",
        advanceAmount: "0",
        advanceMethod: "CASH",
      });
      setMessage("Walk-in repair added.");
      await refresh();
    } else {
      setMessage("Could not confirm the repair. Check the repair list before retrying.");
    }
  };

  const keys = useRef(new Map<string, string>());
  const pending = useRef(new Set<string>());
  const handleRecordPayment = async (
    repairId: string,
    kind: "ADVANCE" | "BALANCE",
    markDelivered = false
  ) => {
    const amount = Number(payAmountMap[repairId] || "0");
    if (amount <= 0) return;
    if (pending.current.has(repairId)) return;
    pending.current.add(repairId);
    const method = payMethodMap[repairId] || "CASH";
    const intent = JSON.stringify([repairId, kind, amount, method, markDelivered]);
    const idempotencyKey = keys.current.get(intent) ?? crypto.randomUUID();
    keys.current.set(intent, idempotencyKey);
    try {
      const res = await fetch(`/api/admin/repairs/${repairId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, method, kind, markDelivered, idempotencyKey }),
      });
      if (!res.ok && res.status !== 409) {
        setMessage("Could not confirm payment. Check payment history before retrying.");
        return;
      }
      setPayAmountMap((p) => ({ ...p, [repairId]: "" }));
      setMessage(res.ok ? "Repair payment saved." : "Check payment history. This payment may already be recorded.");
      await refresh();
      keys.current.delete(intent);
    } catch {
      setMessage("Check payment history before retrying.");
    } finally {
      pending.current.delete(repairId);
    }
  };

  const buildRepairWhatsApp = (r: {
    referenceNumber: string;
    customerPhone: string;
    mobileBrand: string;
    deviceModel: string;
    issueDescription: string;
    estimatedCost?: number | null;
    finalCost?: number | null;
  }) => {
    const clean = r.customerPhone.replace(/\D/g, "");
    const phone = clean.length >= 10 ? `91${clean.slice(-10)}` : clean;
    const cost = r.finalCost ?? r.estimatedCost;
    const msg = `Bujji Cellulars — Repair Receipt\nTicket: ${r.referenceNumber}\nDevice: ${r.mobileBrand} ${r.deviceModel}\nProblem: ${r.issueDescription}\n${cost ? `Cost: ₹${cost}` : "Cost: After checkup"}\nThank you!`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  };

  const handleSave = async (
    repairId: string,
    currentStatus: RepairStatus,
    overrides?: {
      status?: RepairStatus;
      paymentAction?: "REQUEST_PAYMENT" | "VERIFY_ONLINE_UPI" | "REJECT_ONLINE_UPI" | "MARK_COLLECTED";
      rejectionReason?: string;
      paymentRejectionReason?: string;
      note?: string;
    }
  ) => {
    setMessage("");
    const parts = partsMap[repairId] !== undefined ? Number(partsMap[repairId] || 0) : undefined;
    const service = serviceMap[repairId] !== undefined ? Number(serviceMap[repairId] || 0) : undefined;
    const extra = extraMap[repairId] !== undefined ? Number(extraMap[repairId] || 0) : undefined;
    const discount = discountMap[repairId] !== undefined ? Number(discountMap[repairId] || 0) : undefined;
    const hasBreakdown =
      parts !== undefined || service !== undefined || extra !== undefined || discount !== undefined;

    const payload = {
      status: overrides?.status || statusMap[repairId] || currentStatus,
      diagnosisNotes: diagMap[repairId],
      workPerformed: workMap[repairId],
      warrantyInfo: warrantyMap[repairId],
      expectedCompletionDate: expectedDateMap[repairId],
      estimatedCost: estMap[repairId] ? Number(estMap[repairId]) : undefined,
      partsCost: parts,
      serviceCharge: service,
      extraCharge: extra,
      discountAmount: discount,
      finalCost: finalMap[repairId]
        ? Number(finalMap[repairId])
        : hasBreakdown
          ? Math.max(0, (parts || 0) + (service || 0) + (extra || 0) - (discount || 0))
          : undefined,
      paymentAction: overrides?.paymentAction,
      rejectionReason: overrides?.rejectionReason,
      paymentRejectionReason: overrides?.paymentRejectionReason,
      note: overrides?.note,
    };

    const res = await fetch(`/api/admin/repairs/${repairId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json().catch(() => ({}));
    if (res.ok) {
      setMessage(
        overrides?.paymentAction === "REQUEST_PAYMENT"
          ? "Payment requested from customer."
          : overrides?.paymentAction === "VERIFY_ONLINE_UPI"
            ? "Online UPI payment verified and recorded."
            : overrides?.paymentAction === "REJECT_ONLINE_UPI"
              ? "Payment proof rejected."
              : "Repair booking updated."
      );
      await refresh();
    } else {
      setMessage(out.error || "Could not update repair booking.");
    }
  };

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  const visibleJobs = data.repairs
    .filter((repair) => {
      if (filterTab === "NEW") return repair.status === "BOOKING_RECEIVED";
      if (filterTab === "ONGOING") {
        return !["BOOKING_RECEIVED", "READY_FOR_PICKUP", "COMPLETED", "CANCELLED"].includes(repair.status);
      }
      if (filterTab === "READY") return repair.status === "READY_FOR_PICKUP";
      if (filterTab === "PENDING_PAY") {
        return (
          repair.paymentStatus === "PENDING_VERIFICATION" ||
          repair.paymentStatus === "PAYMENT_REQUESTED" ||
          ((repair.remainingBalance || 0) > 0 && repair.status !== "CANCELLED")
        );
      }
      if (filterTab === "COMPLETED") {
        return repair.status === "COMPLETED" || repair.status === "CANCELLED";
      }
      return true;
    }).filter(job =>
    [job.referenceNumber, job.mobileBrand, job.deviceModel, job.customerName, job.customerPhone]
      .join(" ").toLowerCase().includes(jobSearch.trim().toLowerCase())
  );

  return (
    <div className="bb-admin bb-repairs space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Shop Repairs
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
            Repair Management
          </h1>
        </div>
        <Button type="button" onClick={() => setShowWalkIn((s) => !s)}>
          <Plus className="h-4 w-4" />
          Add Walk-in Repair
        </Button>
      </div>

      {showWalkIn && (
        <form
          onSubmit={handleAddWalkIn}
          className="rounded-2xl border border-[#2563EB]/30 bg-white p-5 space-y-3"
        >
          <h2 className="text-base font-bold text-[#111827]">New Walk-in Repair</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
            <input required placeholder="Customer Name" value={walkIn.customerName} onChange={(e) => setWalkIn({ ...walkIn, customerName: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
            <input required placeholder="Phone Number" value={walkIn.customerPhone} onChange={(e) => setWalkIn({ ...walkIn, customerPhone: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
            <input required placeholder="Brand (e.g. Samsung)" value={walkIn.mobileBrand} onChange={(e) => setWalkIn({ ...walkIn, mobileBrand: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
            <input required placeholder="Model (e.g. A55)" value={walkIn.deviceModel} onChange={(e) => setWalkIn({ ...walkIn, deviceModel: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
            <input type="number" min={0} placeholder="Estimated Cost (₹)" value={walkIn.estimatedCost} onChange={(e) => setWalkIn({ ...walkIn, estimatedCost: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
            <input type="number" min={0} placeholder="Advance Paid (₹)" value={walkIn.advanceAmount} onChange={(e) => setWalkIn({ ...walkIn, advanceAmount: e.target.value })} className="h-10 rounded-xl border border-[#E5E7EB] px-3" />
          </div>
          <input required placeholder="Describe the problem..." value={walkIn.issueDescription} onChange={(e) => setWalkIn({ ...walkIn, issueDescription: e.target.value })} className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm">Save Repair Ticket</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowWalkIn(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="bb-directory">
        <input type="search" placeholder="Search repair, phone, device or customer" aria-label="Search repairs"
          value={jobSearch} onChange={e => setJobSearch(e.target.value)} />
        <span role="status">{visibleJobs.length} matching repairs</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", label: `All (${data.repairs.length})` },
            {
              key: "NEW",
              label: `New Requests (${data.repairs.filter((r) => r.status === "BOOKING_RECEIVED").length})`,
            },
            {
              key: "ONGOING",
              label: `Ongoing (${data.repairs.filter((r) => !["BOOKING_RECEIVED", "READY_FOR_PICKUP", "COMPLETED", "CANCELLED"].includes(r.status)).length})`,
            },
            {
              key: "READY",
              label: `Ready for Pickup (${data.repairs.filter((r) => r.status === "READY_FOR_PICKUP").length})`,
            },
            {
              key: "PENDING_PAY",
              label: `Pending Payments (${data.repairs.filter((r) => r.paymentStatus === "PENDING_VERIFICATION" || r.paymentStatus === "PAYMENT_REQUESTED" || ((r.remainingBalance || 0) > 0 && r.status !== "CANCELLED")).length})`,
            },
            {
              key: "COMPLETED",
              label: `Completed (${data.repairs.filter((r) => r.status === "COMPLETED" || r.status === "CANCELLED").length})`,
            },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilterTab(t.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              filterTab === t.key
                ? "bg-[#2563EB] text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {!visibleJobs.length && <p className="p-5 text-center text-slate-600">No repairs match these filters.</p>}
        {visibleJobs.map((repair) => (
          <div
            key={repair.id}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#2563EB]">
                  {repair.referenceNumber}
                </p>
                <h2 className="text-lg font-bold text-[#111827]">
                  {repair.mobileBrand} {repair.deviceModel}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {repair.customerName} &middot; {repair.customerPhone} &middot;{" "}
                  {repair.repairCategory.replace(/_/g, " ")}
                </p>
              </div>
              <Badge variant="blue">{repair.status.replace(/_/g, " ")}</Badge>
            </div>

            <p className="rounded-xl bg-[#F4F6FA] p-3 text-sm text-[#111827]">
              {repair.issueDescription}
            </p>

            {/* Attached Customer Repair Photos */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                <ImageIcon className="h-3.5 w-3.5 text-[#2563EB]" />
                Device Photos ({repair.imageUrls?.length ?? 0})
              </p>
              {repair.imageUrls && repair.imageUrls.length > 0 ? (
                <div className="flex flex-wrap gap-2.5">
                  {repair.imageUrls.map((url, idx) => (
                    <button
                      key={`${repair.id}-img-${idx}`}
                      type="button"
                      onClick={() => {
                        setPreviewError(false);
                        setPreviewUrl(url);
                      }}
                      aria-label={`View repair photo ${idx + 1} for ${repair.referenceNumber}`}
                      className="group relative h-20 w-20 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] transition hover:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 sm:h-24 sm:w-24"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Repair ${repair.referenceNumber} photo ${idx + 1}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
                        <ZoomIn className="h-5 w-5" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No photos attached.</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                defaultValue={repair.status}
                onChange={(e) =>
                  setStatusMap((p) => ({
                    ...p,
                    [repair.id]: e.target.value as RepairStatus,
                  }))
                }
                className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
              >
                {REPAIR_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </select>

              <input
                type="text"
                defaultValue={repair.diagnosisNotes || ""}
                onChange={(e) =>
                  setDiagMap((p) => ({ ...p, [repair.id]: e.target.value }))
                }
                placeholder="Diagnosis notes"
                className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />

              <input
                type="number"
                defaultValue={repair.estimatedCost ?? ""}
                onChange={(e) =>
                  setEstMap((p) => ({ ...p, [repair.id]: e.target.value }))
                }
                placeholder="Estimate ₹"
                className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />

              <input
                type="number"
                defaultValue={repair.finalCost ?? ""}
                onChange={(e) =>
                  setFinalMap((p) => ({ ...p, [repair.id]: e.target.value }))
                }
                placeholder="Final Cost ₹"
                className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {/* Context-Aware Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {repair.status === "BOOKING_RECEIVED" && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSave(repair.id, repair.status, { status: "DEVICE_RECEIVED", note: "Booking accepted and device received" })}
                  >
                    Accept & Mark Device Received
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const reason = window.prompt("Reason for rejecting/cancelling this request:");
                      if (reason) {
                        void handleSave(repair.id, repair.status, { status: "CANCELLED", rejectionReason: reason, note: `Declined: ${reason}` });
                      }
                    }}
                  >
                    Decline Request
                  </Button>
                </>
              )}
              {(repair.status === "DEVICE_RECEIVED" || repair.status === "DIAGNOSIS_IN_PROGRESS" || repair.status === "ESTIMATE_PROVIDED" || repair.status === "AWAITING_CUSTOMER_APPROVAL") && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSave(repair.id, repair.status, { status: "REPAIR_IN_PROGRESS", note: "Repair work started" })}
                >
                  Start Repair
                </Button>
              )}
              {repair.status === "REPAIR_IN_PROGRESS" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSave(repair.id, repair.status, { status: "READY_FOR_PICKUP", note: "Repair completed, ready for pickup" })}
                >
                  Mark Ready for Pickup
                </Button>
              )}
              {repair.status === "READY_FOR_PICKUP" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSave(repair.id, repair.status, { status: "COMPLETED", paymentAction: "MARK_COLLECTED" })}
                >
                  Mark Device Collected
                </Button>
              )}
            </div>

            {/* Work Performed, Warranty, Expected Completion & Cost Breakdown */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 sm:grid-cols-3">
              <input
                type="text"
                defaultValue={repair.workPerformed || ""}
                onChange={(e) => setWorkMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                placeholder="Work performed (e.g. Display replaced)"
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <input
                type="text"
                defaultValue={repair.warrantyInfo || ""}
                onChange={(e) => setWarrantyMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                placeholder="Warranty (e.g. 90 days display warranty)"
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <input
                type="date"
                defaultValue={repair.expectedCompletionDate || ""}
                onChange={(e) => setExpectedDateMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                aria-label="Expected completion date"
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <input
                type="number"
                min={0}
                defaultValue={repair.partsCost ?? ""}
                onChange={(e) => setPartsMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                placeholder="Parts Cost ₹"
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <input
                type="number"
                min={0}
                defaultValue={repair.serviceCharge ?? ""}
                onChange={(e) => setServiceMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                placeholder="Service Charge ₹"
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  defaultValue={repair.extraCharge ?? ""}
                  onChange={(e) => setExtraMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                  placeholder="Extra ₹"
                  className="h-9 w-1/2 rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  defaultValue={repair.discountAmount ?? ""}
                  onChange={(e) => setDiscountMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                  placeholder="Discount ₹"
                  className="h-9 w-1/2 rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs"
                />
              </div>
              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#111827]">
                  Payment Status:{" "}
                  <span className="text-[#2563EB]">{repair.paymentStatus || "UNPAID"}</span>
                  {" · "}Paid: {formatINR(repair.paidAmount || 0)}
                  {" · "}Balance: {formatINR(repair.remainingBalance ?? 0)}
                </span>
                {repair.status !== "CANCELLED" && (repair.remainingBalance ?? (repair.finalCost ?? 0)) > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleSave(repair.id, repair.status, { paymentAction: "REQUEST_PAYMENT" })}
                  >
                    Request Payment from Customer
                  </Button>
                )}
              </div>
            </div>

            {/* Online UPI Payment Proof Verification */}
            {repair.paymentStatus === "PENDING_VERIFICATION" && repair.paymentProofUrl && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-blue-900">
                      Customer Submitted Online UPI Proof
                    </p>
                    <p className="text-xs text-blue-800">
                      UTR: {repair.upiReference || "Not provided"} · Balance Due: {formatINR(repair.remainingBalance ?? repair.finalCost ?? 0)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {brokenProofIds[repair.id] ? (
                      <span className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
                        Screenshot unavailable
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewError(false);
                            setPreviewUrl(repair.paymentProofUrl || null);
                          }}
                          className="group relative h-12 w-12 overflow-hidden rounded-lg border border-blue-300 bg-white cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            key={repair.paymentProofUrl}
                            src={repair.paymentProofUrl}
                            alt={`Payment proof for ${repair.referenceNumber}`}
                            onError={() =>
                              setBrokenProofIds((prev) => ({ ...prev, [repair.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewError(false);
                            setPreviewUrl(repair.paymentProofUrl || null);
                          }}
                          className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                        >
                          View Screenshot
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSave(repair.id, repair.status, { paymentAction: "VERIFY_ONLINE_UPI" })}
                  >
                    Verify & Record UPI Payment
                  </Button>
                  <input
                    type="text"
                    value={rejectReasonMap[repair.id] || ""}
                    onChange={(e) => setRejectReasonMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                    placeholder="Rejection reason..."
                    className="h-8 rounded-lg border border-red-200 bg-white px-2.5 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void handleSave(repair.id, repair.status, {
                        paymentAction: "REJECT_ONLINE_UPI",
                        paymentRejectionReason: rejectReasonMap[repair.id] || "Screenshot unclear or amount mismatch",
                      })
                    }
                  >
                    Reject Proof
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`tel:${repair.customerPhone}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#2563EB]"
              >
                <Phone className="h-3.5 w-3.5 text-[#2563EB]" />
                Call Customer
              </a>
              <a
                href={buildRepairWhatsApp(repair)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp Receipt
              </a>
              <input
                type="number"
                min={1}
                placeholder="Payment ₹"
                value={payAmountMap[repair.id] || ""}
                onChange={(e) => setPayAmountMap((p) => ({ ...p, [repair.id]: e.target.value }))}
                className="h-9 w-28 rounded-xl border border-[#E5E7EB] px-2.5 text-xs"
              />
              <select
                value={payMethodMap[repair.id] || "CASH"}
                onChange={(e) => setPayMethodMap((p) => ({ ...p, [repair.id]: e.target.value as "CASH" | "UPI" | "CARD_AT_STORE" | "OTHER" }))}
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-2 text-xs"
              >
                <option value="CASH">Cash (Store)</option>
                <option value="UPI">UPI (Store)</option>
                <option value="CARD_AT_STORE">Card at Store</option>
                <option value="OTHER">Other</option>
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleRecordPayment(repair.id, "ADVANCE", false)}
              >
                + Advance
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleRecordPayment(repair.id, "BALANCE", true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Delivered
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
              <div className="flex items-center gap-3">
                <span>
                  Estimate: {repair.estimatedCost ? formatINR(repair.estimatedCost) : "—"} | Final:{" "}
                  {repair.finalCost ? formatINR(repair.finalCost) : "—"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedHistory((p) => ({ ...p, [repair.id]: !p[repair.id] }))
                  }
                  className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  {expandedHistory[repair.id] ? "Hide History" : `History (${repair.statusHistory.length})`}
                </button>
              </div>
              <Button
                size="sm"
                onClick={() => handleSave(repair.id, repair.status)}
              >
                Save Changes
              </Button>
            </div>

            {expandedHistory[repair.id] && (
              <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs space-y-2 border border-[#E5E7EB]">
                <p className="font-bold text-[#111827]">Status & Payment History</p>
                {repair.statusHistory.map((h) => (
                  <div key={h.id} className="flex justify-between gap-2 text-[#475569]">
                    <span>
                      <span className="font-semibold text-[#111827]">{h.status.replace(/_/g, " ")}</span>
                      {h.note ? ` — ${h.note}` : ""}
                    </span>
                    <span className="shrink-0 text-[#64748B]">
                      {new Date(h.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </span>
                  </div>
                ))}
                {repair.payments && repair.payments.length > 0 && (
                  <div className="border-t border-[#E5E7EB] pt-2 space-y-1">
                    <p className="font-bold text-[#111827]">Recorded Payments</p>
                    {repair.payments.map((p) => (
                      <div key={p.id} className="flex justify-between text-[#475569]">
                        <span>
                          {p.receiptNumber || "Payment"} · {p.kind} · {p.method} ({p.paymentLocation || "AT_STORE"})
                        </span>
                        <span className="font-semibold text-[#111827]">{formatINR(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Mobile-friendly Photo Preview Modal */}
      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Repair photo preview"
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <p className="text-sm font-semibold text-[#111827]">
                Device Photo Preview
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F4F6FA]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Full
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  aria-label="Close photo preview"
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-[#F4F6FA] p-3">
              {previewError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-xs font-medium text-red-700">
                  Image is unavailable or could not be loaded.
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={previewUrl}
                  src={previewUrl}
                  alt="Enlarged customer repair photo"
                  onError={() => setPreviewError(true)}
                  className="max-h-[70vh] w-auto max-w-full rounded-xl object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
