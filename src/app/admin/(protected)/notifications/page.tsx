"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  formatIstDateTime,
  type AdminNotificationCategory,
} from "@/lib/notifications/types";
import { clearAppBadgeSafely, syncAppBadge } from "@/lib/notifications/app-badge";

interface NotificationItem {
  id: string;
  category: AdminNotificationCategory;
  title: string;
  message: string;
  referenceId?: string | null;
  targetUrl: string;
  isRead: boolean;
  createdAt: string;
}

const CATEGORIES: { id: "ALL" | AdminNotificationCategory; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "ORDER", label: "Orders" },
  { id: "COD_ORDER", label: "COD Orders" },
  { id: "REPAIR", label: "Repairs" },
  { id: "PAYMENT_PROOF", label: "Payment Proof" },
  { id: "CANCELLATION", label: "Cancellations" },
  { id: "INVESTIGATION", label: "Investigations" },
  { id: "REFUND", label: "Refunds" },
  { id: "LOW_STOCK", label: "Low Stock" },
  { id: "OUT_OF_STOCK", label: "Out of Stock" },
  { id: "SECURITY", label: "Security" },
];

export default function AdminNotificationsPage() {
  const [category, setCategory] = useState<"ALL" | AdminNotificationCategory>("ALL");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/notifications?category=${category}&limit=100`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: NotificationItem[];
          unreadCount?: number;
        };
        setItems(data.notifications || []);
        if (typeof data.unreadCount === "number") {
          void syncAppBadge(data.unreadCount);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleMarkRead = async (id: string) => {
    await fetch(`/api/admin/notifications/${id}`, { method: "PATCH" });
    setItems((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      void syncAppBadge(next.filter((n) => !n.isRead).length);
      return next;
    });
  };

  const handleMarkAll = async () => {
    await fetch("/api/admin/notifications/mark-all-read", { method: "POST" });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    void clearAppBadgeSafely();
  };

  const handleClearAll = async () => {
    await fetch("/api/admin/notifications", { method: "DELETE" });
    setItems([]);
    void clearAppBadgeSafely();
  };

  return (
    <div className="bb-admin bb-notifications space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Alerts &amp; Activity
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
            Notifications
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={handleMarkAll}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
          <Button size="sm" variant="outline" onClick={handleClearAll}>
            <Trash2 className="h-4 w-4 text-red-500" />
            Clear Notifications
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="bb-count">{items.filter(item => !item.isRead).length} unread</span>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            aria-pressed={category === c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              category === c.id
                ? "bg-[#2563EB] text-white"
                : "bg-white border border-[#E5E7EB] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-12 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#64748B]" />
          <p className="mt-3 text-sm font-semibold text-[#111827]">
            No notifications in this category
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 sm:p-5 transition ${
                n.isRead
                  ? "border-[#E5E7EB] bg-white"
                  : "border-[#2563EB]/30 bg-[#EFF6FF]/40"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={n.isRead ? "neutral" : "blue"}>
                      {n.category.replace(/_/g, " ")}
                    </Badge>
                    <span className="text-xs text-[#64748B]">
                      {formatIstDateTime(n.createdAt)}
                    </span>
                  </div>
                  <Link
                    href={n.targetUrl}
                    onClick={() => {
                      if (!n.isRead) void handleMarkRead(n.id);
                    }}
                    className="block text-sm font-bold text-[#111827] hover:text-[#2563EB]"
                  >
                    {n.title}
                  </Link>
                  <p className="text-xs text-[#64748B]">{n.message}</p>
                </div>
                {!n.isRead && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleMarkRead(n.id)}
                  >
                    Mark as read
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
