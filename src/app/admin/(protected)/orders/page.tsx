"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { OrderStatus } from "@/types/domain";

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

export default function AdminOrdersPage() {
  const { data, loading, refresh } = useAdminState();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleVerifyPayment = async (
    orderId: string,
    action: "VERIFY" | "REJECT"
  ) => {
    setBusyId(orderId);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/verify-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) setError(body.error || "Payment update failed.");
      else {
        setMessage(
          action === "VERIFY"
            ? "Payment verified, stock deducted, and order confirmed."
            : "Payment rejected."
        );
        await refresh();
      }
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
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Fulfillment &amp; UPI Verification
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Orders Management
        </h1>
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
        {data.orders.map((order) => (
          <div
            key={order.id}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4"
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
                    : "Home Delivery"}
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
                {order.payment && (
                  <Badge
                    variant={
                      order.payment.status === "VERIFIED"
                        ? "success"
                        : "neutral"
                    }
                  >
                    Payment: {order.payment.status.replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Items
                </p>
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

              <div className="rounded-xl bg-[#F4F6FA] p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#111827]">
                  UPI Payment Record
                </p>
                <p className="text-[#64748B]">
                  UTR / Reference:{" "}
                  <span className="font-mono font-semibold text-[#111827]">
                    {order.payment?.upiReference || "Not provided"}
                  </span>
                </p>
                {order.payment?.screenshotUrl && (
                  <a
                    href={order.payment.screenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block font-semibold text-[#2563EB] hover:underline"
                  >
                    View Uploaded Screenshot
                  </a>
                )}
                {order.payment?.status === "PENDING_VERIFICATION" && (
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      disabled={busyId === order.id}
                      onClick={() => handleVerifyPayment(order.id, "VERIFY")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify UPI &amp; Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === order.id}
                      onClick={() => handleVerifyPayment(order.id, "REJECT")}
                    >
                      <XCircle className="h-3.5 w-3.5 text-red-500" />
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
