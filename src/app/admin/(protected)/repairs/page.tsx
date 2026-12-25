"use client";

import { useState } from "react";
import { ExternalLink, Image as ImageIcon, X, ZoomIn } from "lucide-react";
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
  const { data, loading, refresh } = useAdminState();
  const [statusMap, setStatusMap] = useState<Record<string, RepairStatus>>({});
  const [diagMap, setDiagMap] = useState<Record<string, string>>({});
  const [estMap, setEstMap] = useState<Record<string, string>>({});
  const [finalMap, setFinalMap] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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

  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Service Lab
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Repair Management
        </h1>
      </div>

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

            <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
              <span>
                Current Estimate:{" "}
                {repair.estimatedCost ? formatINR(repair.estimatedCost) : "—"} |
                Final: {repair.finalCost ? formatINR(repair.finalCost) : "—"}
              </span>
              <Button
                size="sm"
                onClick={() => handleSave(repair.id, repair.status)}
              >
                Save Update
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
