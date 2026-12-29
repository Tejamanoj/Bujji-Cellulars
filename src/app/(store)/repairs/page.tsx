"use client";

import { contactErrors, phoneDigits, useFieldChecks } from "@/components/fieldChecks";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Search,
  Upload,
  Wrench,
  AlertCircle,
} from "lucide-react";
import type { RepairBookingRecord, RepairCategory, RepairStatus } from "@/types/domain";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CustomerMyRepairs } from "@/components/repairs/CustomerMyRepairs";

const REPAIR_CATEGORIES: { value: RepairCategory; label: string }[] = [
  { value: "DISPLAY_REPLACEMENT", label: "Display replacement" },
  { value: "BATTERY_REPLACEMENT", label: "Battery replacement" },
  { value: "CHARGING_PORT_REPAIR", label: "Charging port repair" },
  { value: "SPEAKER_PROBLEMS", label: "Speaker problems" },
  { value: "CAMERA_PROBLEMS", label: "Camera problems" },
  { value: "SOFTWARE_ISSUES", label: "Software issues" },
  { value: "WATER_DAMAGE", label: "Water damage" },
  { value: "OTHER_ISSUES", label: "Other issues" },
];

const TRACKING_STAGES: { status: RepairStatus; label: string }[] = [
  { status: "BOOKING_RECEIVED", label: "Booking received" },
  { status: "DEVICE_RECEIVED", label: "Device received" },
  { status: "DIAGNOSIS_IN_PROGRESS", label: "Diagnosis in progress" },
  { status: "ESTIMATE_PROVIDED", label: "Estimate provided" },
  { status: "AWAITING_CUSTOMER_APPROVAL", label: "Awaiting customer approval" },
  { status: "REPAIR_IN_PROGRESS", label: "Repair in progress" },
  { status: "READY_FOR_PICKUP", label: "Ready for pickup" },
  { status: "COMPLETED", label: "Completed" },
];

function RepairsContent() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("ref") || "";

  const [profile, setProfile] = useState<{
    name: string; phone: string | null; email: string;
  } | null>(null);
  // Undefined means untouched. An intentionally cleared field must stay empty.
  const [nameEdit, setCustomerName] = useState<string>();
  const [phoneEdit, setCustomerPhone] = useState<string>();
  const [emailEdit, setCustomerEmail] = useState<string>();
  const customerName = nameEdit ?? profile?.name ?? "";
  const customerPhone = phoneEdit ?? profile?.phone ?? "";
  const customerEmail = emailEdit ?? profile?.email ?? "";

  function restoreContact() {
    setCustomerName(undefined);
    setCustomerPhone(undefined);
    setCustomerEmail(undefined);
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/account/repair-contact", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!controller.signal.aborted && data?.contact) setProfile(data.contact);
      })
      .catch(() => {
        // Keep manual entry available if the profile cannot be loaded.
      });
    return () => controller.abort();
  }, []);
  const [mobileBrand, setMobileBrand] = useState("Apple");
  const [deviceModel, setDeviceModel] = useState("");
  const [repairCategory, setRepairCategory] = useState<RepairCategory>("DISPLAY_REPLACEMENT");
  const [issueDescription, setIssueDescription] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [createdBooking, setCreatedBooking] = useState<RepairBookingRecord | null>(null);

  const [trackQuery, setTrackQuery] = useState(initialRef || "");
  type Tracking = Pick<RepairBookingRecord, "referenceNumber" | "mobileBrand" | "deviceModel" |
    "repairCategory" | "status" | "diagnosisNotes" | "estimatedCost" | "finalCost">;
  const [tracked, setTracked] = useState<Tracking | null>(null);
  const [trackError, setTrackError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const lookup = useRef<AbortController | null>(null);

  const handleLookup = useCallback(async (q: string) => {
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setTracked(null);
    setTrackingLoading(true);
    setTrackError("");
    setNeedsLogin(false);
    try {
      const res = await fetch(`/api/repairs?query=${encodeURIComponent(q.trim())}`,
        { cache: "no-store", signal: controller.signal });
      const data = (await res.json()) as { booking?: Tracking; error?: string };
      if (controller.signal.aborted) return;
      if (!res.ok || !data.booking) {
        setNeedsLogin(res.status === 401);
        setTrackError(data.error || "Repair record not found.");
      } else {
        setTracked(data.booking);
      }
    } catch {
      if (!controller.signal.aborted) setTrackError("Unable to search repair records.");
    } finally {
      if (!controller.signal.aborted) setTrackingLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (initialRef) void handleLookup(initialRef);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      lookup.current?.abort();
    };
  }, [initialRef, handleLookup]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setBookingError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "repairs");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setBookingError(data.error || "Image upload failed.");
      } else {
        setImageUrls((prev) => [...prev.slice(0, 3), data.url!]);
      }
    } catch {
      setBookingError("Failed to upload device photo.");
    } finally {
      setUploading(false);
    }
  };

  const [today] = useState(() => new Date(Date.now() + 19800000).toISOString().slice(0, 10));
  const fields = useFieldChecks({
    ...contactErrors(customerName, customerPhone, customerEmail.trim() || undefined),
    deviceModel: deviceModel.trim() && deviceModel.trim().length <= 80 ? "" : "Enter a model (up to 80 characters).",
    preferredDate: preferredDate && preferredDate >= today
      ? "" : "Choose today or a later date.",
    issueDescription: issueDescription.trim().length >= 8 && issueDescription.trim().length <= 1500
      ? "" : "Describe the issue in 8–1500 characters.",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fields.validate()) return;
    setBookingError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone: phoneDigits(customerPhone),
          customerEmail: customerEmail.trim(),
          mobileBrand,
          deviceModel,
          repairCategory,
          issueDescription,
          preferredDate,
          imageUrls,
        }),
      });
      const data = (await res.json()) as {
        booking?: RepairBookingRecord;
        error?: string;
      };
      if (!res.ok || !data.booking) {
        setBookingError(data.error || "Could not submit repair booking.");
      } else {
        lookup.current?.abort();
        setTrackingLoading(false);
        setNeedsLogin(false);
        setTrackError("");
        setCreatedBooking(data.booking);
        setTracked(data.booking);
        setTrackQuery(data.booking.referenceNumber);
        window.dispatchEvent(new Event("bc-repair-created"));
      }
    } catch {
      setBookingError("Network error submitting booking.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentStageIndex = tracked
    ? TRACKING_STAGES.findIndex((s) => s.status === tracked.status)
    : -1;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#E5E7EB] pb-6">
        <Badge variant="blue">Certified Mobile Service Lab</Badge>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
          Mobile Repair Booking &amp; Live Tracking
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#64748B]">
          Submit your device issue, upload photos, get an upfront repair
          estimate, and follow all 8 stages of service transparently.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Booking Form */}
        <div className="lg:col-span-7">
          {createdBooking ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-8 space-y-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <div>
                  <h2 className="text-xl font-bold text-[#111827]">
                    Repair Booking Confirmed!
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    Save your unique reference number to track repair progress.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Reference Number
                </p>
                <p className="mt-1 text-2xl font-mono font-bold text-[#2563EB]">
                  {createdBooking.referenceNumber}
                </p>
                <p className="mt-2 text-sm text-[#111827]">
                  {createdBooking.mobileBrand} {createdBooking.deviceModel} &bull;{" "}
                  {createdBooking.repairCategory.replace(/_/g, " ")}
                </p>
              </div>

              <Button
                variant="outline"
                onClick={() => {
                  setCreatedBooking(null);
                  fields.reset();
                  restoreContact();
                  setPreferredDate("");
                  setDeviceModel("");
                  setIssueDescription("");
                  setImageUrls([]);
                }}
              >
                Book Another Repair
              </Button>
            </div>
          ) : (
            <form
              noValidate onSubmit={handleSubmit}
              className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-center gap-2.5">
                <Wrench className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-xl font-bold text-[#111827]">
                  Book a Repair Service
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Mobile Brand
                  </label>
                  <select
                    value={mobileBrand}
                    onChange={(e) => setMobileBrand(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  >
                    {["Apple", "Samsung", "OnePlus", "Google", "Xiaomi", "Vivo", "Oppo", "Realme", "Other"].map(
                      (b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Device Model
                  </label>
                  <input {...fields.props("deviceModel")}
                    type="text"
                    required
                    value={deviceModel}
                    onChange={(e) => setDeviceModel(e.target.value)}
                    placeholder="e.g. iPhone 15 Pro / Galaxy S24"
                    className="aria-invalid:border-red-600 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />{fields.note("deviceModel")}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Repair Problem
                  </label>
                  <select
                    value={repairCategory}
                    onChange={(e) =>
                      setRepairCategory(e.target.value as RepairCategory)
                    }
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  >
                    {REPAIR_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Preferred Drop-off / Visit Date
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input {...fields.props("preferredDate")}
                      type="date"
                      required
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="aria-invalid:border-red-600 h-11 w-full rounded-xl border border-[#E5E7EB] pl-10 pr-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                    />{fields.note("preferredDate")}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Describe the Issue
                </label>
                <textarea {...fields.props("issueDescription")}
                  rows={3}
                  required
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="Describe screen damage, battery drain, charging port looseness, or water exposure..."
                  className="aria-invalid:border-red-600 w-full rounded-xl border border-[#E5E7EB] p-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />{fields.note("issueDescription")}
              </div>

              {/* Upload device photos */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Device Photos (Optional, JPG/PNG/WEBP max 5MB)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/40 bg-[#F4F6FA] p-4 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF]">
                  <Upload className="h-4 w-4" />
                  {uploading ? "Uploading photo..." : "Upload Device Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                {imageUrls.length > 0 && (
                  <p className="mt-1.5 text-xs text-emerald-700">
                    {imageUrls.length} photo(s) attached cleanly.
                  </p>
                )}
              </div>

              {profile && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm">
                  <p>Contact details for this repair only. You can edit them below.</p>
                  {(nameEdit !== undefined || phoneEdit !== undefined || emailEdit !== undefined) && (
                    <button type="button" className="py-2 font-semibold text-blue-700" onClick={restoreContact}>
                      Use my details
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="repair-name" className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Contact name
                  </label>
                  <input {...fields.props("fullName")}
                    type="text"
                    required
                    id="repair-name"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="aria-invalid:border-red-600 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />{fields.note("fullName")}
                </div>
                <div>
                  <label htmlFor="repair-tel" className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Mobile Number
                  </label>
                  <input {...fields.props("phone")}
                    type="tel"
                    required
                    id="repair-tel"
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98480 12345"
                    className="aria-invalid:border-red-600 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />{fields.note("phone")}
                </div>
                <div>
                  <label htmlFor="repair-email" className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Email (Optional)
                  </label>
                  <input {...fields.props("email")}
                    type="email"
                    id="repair-email"
                    autoComplete="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="aria-invalid:border-red-600 h-11 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />{fields.note("email")}
                </div>
              </div>

              {bookingError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {bookingError}
                </div>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full">
                {submitting ? "Submitting Booking..." : "Submit Repair Booking"}
              </Button>
            </form>
          )}
        </div>

        {/* Repair Tracking Panel */}
        <div id="track" className="lg:col-span-5">
          <div className="rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 sm:p-7 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[#111827]">
                Track Repair Status
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Sign in with the account used for booking. Enter the repair reference or full mobile number. For walk-in repairs, contact the store.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLookup(trackQuery);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  required maxLength={80} disabled={trackingLoading}
                  value={trackQuery}
                  onChange={(e) => { setTrackQuery(e.target.value); setTracked(null); setTrackError(""); }}
                  placeholder="Reference number or phone"
                  className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <Button type="submit" size="sm" disabled={trackingLoading || !trackQuery.trim()} className="h-10">
                {trackingLoading ? "..." : "Track"}
              </Button>
            </form>

            {needsLogin && <Link className="font-semibold text-blue-700" href="/account?next=%2Frepairs%23track">Sign in to track repairs</Link>}
            {trackError && (
              <p className="text-xs font-medium text-red-600">{trackError}</p>
            )}

            {tracked && (
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                  <div>
                    <p className="text-xs font-mono font-semibold text-[#2563EB]">
                      {tracked.referenceNumber}
                    </p>
                    <p className="text-base font-bold text-[#111827]">
                      {tracked.mobileBrand} {tracked.deviceModel}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {tracked.repairCategory.replace(/_/g, " ")}
                    </p>
                  </div>
                  <Badge variant="blue">
                    {tracked.status.replace(/_/g, " ")}
                  </Badge>
                </div>

                {tracked.diagnosisNotes && (
                  <div className="rounded-xl bg-[#F4F6FA] p-3 text-xs">
                    <span className="font-semibold text-[#111827]">
                      Technician Diagnosis:{" "}
                    </span>
                    <span className="text-[#64748B]">{tracked.diagnosisNotes}</span>
                  </div>
                )}

                {(tracked.estimatedCost !== null || tracked.finalCost !== null) && (
                  <div className="flex items-center justify-between rounded-xl bg-[#EFF6FF] px-3.5 py-2.5 text-sm">
                    <span className="font-medium text-[#111827]">
                      {tracked.finalCost != null ? "Final Repair Cost" : "Estimated Cost"}
                    </span>
                    <span className="font-bold text-[#2563EB]">
                      {formatINR((tracked.finalCost ?? tracked.estimatedCost) || 0)}
                    </span>
                  </div>
                )}

                {/* 8-Stage Progress Stepper */}
                <div className="space-y-2 pt-1">
                  {TRACKING_STAGES.map((stage, idx) => {
                    const completed = idx <= currentStageIndex;
                    return (
                      <div key={stage.status} className="flex items-center gap-3">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            completed
                              ? "bg-[#2563EB] text-white"
                              : "bg-[#F4F6FA] text-[#64748B] border border-[#E5E7EB]"
                          }`}
                        >
                          {completed ? "✓" : idx + 1}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            completed ? "text-[#111827]" : "text-[#64748B]"
                          }`}
                        >
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <CustomerMyRepairs />
    </div>
  );
}

export default function RepairsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12">
          <div className="h-96 animate-pulse rounded-3xl bg-[#F4F6FA]" />
        </div>
      }
    >
      <RepairsContent />
    </Suspense>
  );
}
