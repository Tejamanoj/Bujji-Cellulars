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
  const { data, loading, refresh, error: loadError } = useAdminState("repairs");
  const [statusMap, setStatusMap] = useState<Record<string, RepairStatus>>({});
  const [diagMap, setDiagMap] = useState<Record<string, string>>({});
  const [estMap, setEstMap] = useState<Record<string, string>>({});
  const [finalMap, setFinalMap] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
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
  const [payMethodMap, setPayMethodMap] = useState<Record<string, "CASH" | "UPI" | "CARD_AT_STORE">>({});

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

  const handleSave = async (repairId: string, currentStatus: RepairStatus) => {
    setMessage("");
    const res = await fetch(`/api/admin/repairs/${repairId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: statusMap[repairId] || currentStatus,
        diagnosisNotes: diagMap[repairId],
        estimatedCost: estMap[repairId] ? Number(estMap[repairId]) : undefined,
        finalCost: finalMap[repairId] ? Number(finalMap[repairId]) : undefined,
      }),
    });
    if (res.ok) {
      setMessage("Repair booking updated.");
      await refresh();
    }
  };

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="space-y-8">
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

      <div className="space-y-4">
        {data.repairs.map((repair) => (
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
                      onClick={() => setPreviewUrl(url)}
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
                onChange={(e) => setPayMethodMap((p) => ({ ...p, [repair.id]: e.target.value as "CASH" | "UPI" | "CARD_AT_STORE" }))}
                className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-2 text-xs"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD_AT_STORE">Card</option>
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

            <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
              <span>
                Estimate:{" "}
                {repair.estimatedCost ? formatINR(repair.estimatedCost) : "—"} |
                Final: {repair.finalCost ? formatINR(repair.finalCost) : "—"}
              </span>
              <Button
                size="sm"
                onClick={() => handleSave(repair.id, repair.status)}
              >
                Save Changes
              </Button>
            </div>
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Enlarged customer repair photo"
                className="max-h-[70vh] w-auto max-w-full rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
