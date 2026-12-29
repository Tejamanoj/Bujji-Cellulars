"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  Search,
  X,
  XCircle,
  ZoomIn,
} from "lucide-react";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { OrderStatus, PaymentStatus } from "@/types/domain";

const ORDER_STATUSES: OrderStatus[] = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "READY_FOR_PICKUP",
  "DELIVERED",
  "CANCELLATION_REQUESTED",
  "CANCELLED",
];

const PAYMENT_FILTERS: { id: "ALL" | PaymentStatus; label: string }[] = [
  { id: "ALL", label: "All Payments" },
  { id: "PENDING_VERIFICATION", label: "Pending Verification" },
  { id: "VERIFIED", label: "Payment Received" },
  { id: "UNDER_INVESTIGATION", label: "Under Investigation" },
  { id: "REJECTED", label: "Rejected" },
  { id: "REFUND_REQUIRED", label: "Refund Required" },
  { id: "REFUNDED", label: "Refunded" },
  { id: "COD_PENDING", label: "COD Pending" },
  { id: "CASH_COLLECTED", label: "Cash Collected" },
];

const REJECTION_REASONS = [
  "Payment not received after investigation",
  "Incorrect amount",
  "Invalid screenshot",
  "Duplicate transaction",
  "Unclear screenshot",
  "Other reason",
];

function paymentBadgeVariant(status: PaymentStatus): "success" | "blue" | "neutral" {
  if (status === "VERIFIED" || status === "CASH_COLLECTED") return "success";
  if (status === "PENDING_VERIFICATION" || status === "UNDER_INVESTIGATION") return "blue";
  return "neutral";
}

export default function AdminOrdersPage() {
  const { data, loading, refresh, error: loadError } = useAdminState("orders");
  const [filter, setFilter] = useState<"ALL" | PaymentStatus>("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Record<string, boolean>>({});

  // Per-order action state
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [refundReasonMap, setRefundReasonMap] = useState<Record<string, string>>({});
  const [refundRefMap, setRefundRefMap] = useState<Record<string, string>>({});
  const [refundAmtMap, setRefundAmtMap] = useState<Record<string, string>>({});

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.orders.filter((o) => {
      if (filter !== "ALL" && o.payment?.status !== filter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.payment?.upiReference || "").toLowerCase().includes(q)
      );
    });
  }, [data, filter, query]);

  const handlePaymentAction = async (
    orderId: string,
    action:
      | "VERIFY"
      | "UNDER_INVESTIGATION"
      | "REJECT"
      | "REFUND_REQUIRED"
      | "REFUNDED"
      | "CASH_COLLECTED",
    extra?: {
      rejectionReason?: string;
      refundReason?: string;
      refundAmount?: number;
      refundReference?: string;
      notes?: string;
    }
  ) => {
    setBusyId(orderId);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/verify-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error || "Payment update failed.");
      } else {
        setMessage(`Payment updated (${action.replace(/_/g, " ")}).`);
        await refresh();
      }
    } catch {
      setError("Could not confirm this change. Check the latest records before retrying.");
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setBusyId(orderId);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) setError(body.error || "Status update failed.");
      else {
        setMessage(`Order status updated to ${status.replace(/_/g, " ")}.`);
        await refresh();
      }
    } catch {
      setError("Could not confirm this change. Check the latest records before retrying.");
    } finally {
      setBusyId(null);
    }
  };

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="bb-admin bb-orders space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Fulfillment, UPI Verification &amp; COD
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Orders and payments
        </h1>
      </div>

      <div className="bb-totals">
        <span>All orders <strong>{data.orders.length}</strong></span>
        <span>Results <strong>{filteredOrders.length}</strong></span>
      </div>
      {/* Search & Filters */}
      <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search orders" placeholder="Order, name, phone or UTR"
            className="h-10 w-full rounded-xl border border-[#E5E7EB] pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_FILTERS.map((f) => (
            <button
              key={f.id}
              aria-pressed={filter === f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === f.id
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#64748B]">
            No orders match your current filter.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const p = order.payment;
            const isCod = p?.method === "CASH_ON_DELIVERY";
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <p className="text-xs font-mono text-[#2563EB]">
                      {order.orderNumber}
                    </p>
                    <p className="text-lg font-bold text-[#111827]">
                      {order.customerName} &bull; {formatINR(order.totalAmount)}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {order.customerPhone} &middot; {order.customerEmail} &middot;{" "}
                      {order.fulfillmentType === "STORE_PICKUP"
                        ? "Store Pickup"
                        : "Home Delivery"}{" "}
                      &middot; {isCod ? "Cash on Delivery" : "UPI"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(e) =>
                        handleStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] focus:border-[#2563EB] focus:outline-none"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                    {p && (
                      <Badge variant={paymentBadgeVariant(p.status)}>
                        {p.status.replace(/_/g, " ")}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Items & History */}
                  <div className="space-y-3 text-sm">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                        Items
                      </p>
                      <div className="mt-1 space-y-1">
                        {order.items.map((item) => (
                          <p key={item.id} className="text-[#111827]">
                            {item.productName}{" "}
                            {item.variantLabel ? `(${item.variantLabel})` : ""} &times;{" "}
                            {item.quantity} —{" "}
                            <span className="font-semibold">
                              {formatINR(item.totalPrice)}
                            </span>
                          </p>
                        ))}
                      </div>
                    </div>

                    {p?.history && p.history.length > 0 && (
                      <div className="rounded-xl bg-[#F4F6FA] p-3 text-[11px] space-y-1">
                        <p className="font-semibold text-[#111827]">
                          Payment Verification History
                        </p>
                        {p.history.map((h, i) => (
                          <p key={i} className="text-[#64748B]">
                            <span className="font-semibold text-[#111827]">
                              {h.status.replace(/_/g, " ")}
                            </span>
                            : {h.note} ({new Date(h.at).toLocaleString("en-IN")})
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payment Proof & Admin Actions */}
                  {p && (
                    <div className="rounded-xl bg-[#F4F6FA] p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="font-semibold text-[#111827]">
                            {isCod ? "COD Payment Record" : "UPI Payment Record"}
                          </p>
                          {!isCod && (
                            <p className="text-[#64748B]">
                              UTR / Ref:{" "}
                              <span className="font-mono font-semibold text-[#111827]">
                                {p.upiReference || "Not provided"}
                              </span>
                            </p>
                          )}
                          {p.submittedAt && (
                            <p className="text-[#64748B]">
                              Submitted: {new Date(p.submittedAt).toLocaleString("en-IN")}
                            </p>
                          )}
                          {p.rejectionReason && (
                            <p className="text-red-600 font-medium">
                              Rejected: {p.rejectionReason}
                            </p>
                          )}
                          {p.refundReference && (
                            <p className="text-emerald-700 font-medium">
                              Refunded {formatINR(p.refundAmount ?? p.amount)} (Ref: {p.refundReference})
                            </p>
                          )}
                        </div>

                        {p.screenshotUrl && (
                          brokenThumbIds[p.id] ? (
                            <span className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
                              Screenshot unavailable
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewError(false);
                                setPreviewUrl(p.screenshotUrl!);
                              }}
                              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white cursor-pointer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                key={p.screenshotUrl}
                                src={p.screenshotUrl}
                                alt={`Payment proof for ${order.orderNumber}`}
                                onError={() =>
                                  setBrokenThumbIds((prev) => ({ ...prev, [p.id]: true }))
                                }
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/40 group-hover:opacity-100">
                                <ZoomIn className="h-4 w-4" />
                              </span>
                            </button>
                          )
                        )}
                      </div>

                      {!isCod && !p.screenshotUrl && (
                        <p className="flex items-center gap-1.5 text-amber-700">
                          <ImageIcon className="h-3.5 w-3.5" />
                          No screenshot uploaded yet.
                        </p>
                      )}

                      {/* Action Buttons */}
                      {isCod && p.status === "COD_PENDING" && (
                        <Button
                          size="sm"
                          disabled={busyId === order.id}
                          onClick={() => handlePaymentAction(order.id, "CASH_COLLECTED")}
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          Mark Cash Collected
                        </Button>
                      )}

                      {!isCod &&
                        (p.status === "PENDING_VERIFICATION" ||
                          p.status === "UNDER_INVESTIGATION") && (
                          <div className="space-y-2.5 border-t border-[#E5E7EB] pt-2.5">
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                disabled={busyId === order.id}
                                onClick={() => handlePaymentAction(order.id, "VERIFY")}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Payment Received
                              </Button>
                              {p.status !== "UNDER_INVESTIGATION" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busyId === order.id}
                                  onClick={() =>
                                    handlePaymentAction(order.id, "UNDER_INVESTIGATION")
                                  }
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Under Investigation
                                </Button>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={rejectReasonMap[order.id] || REJECTION_REASONS[0]}
                                onChange={(e) =>
                                  setRejectReasonMap((m) => ({
                                    ...m,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                className="h-8 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px]"
                              >
                                {REJECTION_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === order.id}
                                onClick={() =>
                                  handlePaymentAction(order.id, "REJECT", {
                                    rejectionReason:
                                      rejectReasonMap[order.id] || REJECTION_REASONS[0],
                                  })
                                }
                              >
                                <XCircle className="h-3.5 w-3.5 text-red-500" />
                                Reject Proof
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === order.id}
                                onClick={() => handleStatusChange(order.id, "CANCELLED")}
                              >
                                Cancel &amp; Release Stock
                              </Button>
                            </div>
                            <p className="text-[11px] text-[#64748B]">
                              <strong>Reject Proof</strong> keeps stock reserved so the customer can resubmit.{" "}
                              <strong>Cancel &amp; Release Stock</strong> immediately frees reserved inventory while keeping payment history.
                            </p>
                          </div>
                        )}

                      {!isCod &&
                        p.status === "REJECTED" &&
                        order.status === "PENDING_PAYMENT" && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5">
                            <span className="text-[11px] text-[#64748B]">
                              Stock still reserved for customer resubmission.
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === order.id}
                              onClick={() => handleStatusChange(order.id, "CANCELLED")}
                            >
                              Cancel &amp; Release Stock
                            </Button>
                          </div>
                        )}

                      {!isCod && p.status === "VERIFIED" && (
                        <div className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-2.5">
                          <input
                            type="text"
                            placeholder="Refund reason (if cannot fulfill)"
                            value={refundReasonMap[order.id] || ""}
                            onChange={(e) =>
                              setRefundReasonMap((m) => ({
                                ...m,
                                [order.id]: e.target.value,
                              }))
                            }
                            className="h-8 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px]"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === order.id}
                            onClick={() =>
                              handlePaymentAction(order.id, "REFUND_REQUIRED", {
                                refundReason:
                                  refundReasonMap[order.id] || "Order cannot be fulfilled",
                              })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Refund Required
                          </Button>
                        </div>
                      )}

                      {!isCod && p.status === "REFUND_REQUIRED" && (
                        <div className="space-y-2 border-t border-[#E5E7EB] pt-2.5">
                          <p className="text-[11px] text-amber-800">
                            Direct UPI refunds are processed manually from your bank app.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="number"
                              placeholder={`Amount (₹${p.amount})`}
                              value={refundAmtMap[order.id] || ""}
                              onChange={(e) =>
                                setRefundAmtMap((m) => ({
                                  ...m,
                                  [order.id]: e.target.value,
                                }))
                              }
                              className="h-8 w-28 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px]"
                            />
                            <input
                              type="text"
                              placeholder="Refund UTR / Ref"
                              value={refundRefMap[order.id] || ""}
                              onChange={(e) =>
                                setRefundRefMap((m) => ({
                                  ...m,
                                  [order.id]: e.target.value,
                                }))
                              }
                              className="h-8 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px]"
                            />
                            <Button
                              size="sm"
                              disabled={busyId === order.id}
                              onClick={() =>
                                handlePaymentAction(order.id, "REFUNDED", {
                                  refundAmount: refundAmtMap[order.id]
                                    ? Number(refundAmtMap[order.id])
                                    : p.amount,
                                  refundReference: refundRefMap[order.id] || "",
                                })
                              }
                            >
                              Mark Refunded
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Secure Private Screenshot Modal */}
      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <p className="text-sm font-semibold text-[#111827]">
                Payment Proof Preview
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
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F6FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-[#F4F6FA] p-3">
              {previewError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-xs font-medium text-red-700">
                  Payment screenshot is unavailable or could not be loaded.
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={previewUrl}
                  src={previewUrl}
                  alt="Payment screenshot"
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
