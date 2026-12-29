"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import {
  formatIstDateTime,
  type AdminNotificationCategory,
  type AdminNotificationPreferences,
} from "@/lib/notifications/types";
import { syncAppBadge } from "@/lib/notifications/app-badge";

interface NotificationRow {
  id: string;
  category: AdminNotificationCategory;
  title: string;
  message: string;
  referenceId?: string | null;
  targetUrl: string;
  isRead: boolean;
  createdAt: string;
}

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Browser autoplay restriction ignored safely
  }
}

export function AdminNotificationBell() {
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const prevUnreadRef = useRef<number | null>(null);
  const lastPollTsRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const open = openPath === pathname;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenPath(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPath(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const loadNotifications = useCallback(async (force = false) => {
    if (document.visibilityState === "hidden") return;
    const now = Date.now();
    if (!force && now - lastPollTsRef.current < 45_000) return;
    lastPollTsRef.current = now;
    try {
      const res = await fetch("/api/admin/notifications?limit=15", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications: NotificationRow[];
        unreadCount: number;
        preferences?: AdminNotificationPreferences;
      };
      setItems(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
      void syncAppBadge(data.unreadCount || 0);
      const allowSound = data.preferences?.soundEnabled !== false;
      setSoundEnabled(allowSound);

      if (
        prevUnreadRef.current !== null &&
        data.unreadCount > prevUnreadRef.current &&
        allowSound
      ) {
        playSoftChime();
      }
      prevUnreadRef.current = data.unreadCount;
      try {
        window.localStorage.setItem("bujji_admin_notif_polled_at", String(Date.now()));
      } catch {
        // Ignore storage errors
      }
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void loadNotifications(true);
    }, 0);
    // Lightweight 60s poll ONLY when tab is visible and no sibling tab polled recently
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      try {
        const lastOther = Number(
          window.localStorage.getItem("bujji_admin_notif_polled_at") || "0"
        );
        if (Date.now() - lastOther < 45_000) return;
      } catch {
        // Ignore storage errors
      }
      void loadNotifications();
    }, 60_000);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    await fetch(`/api/admin/notifications/${id}`, { method: "PATCH" });
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((c) => {
      const next = Math.max(0, c - 1);
      void syncAppBadge(next);
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    await fetch("/api/admin/notifications/mark-all-read", { method: "POST" });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    void syncAppBadge(0);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpenPath((prev) => (prev === pathname ? null : pathname))}
        aria-label="Admin notifications"
        data-sound={soundEnabled ? "on" : "off"}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] transition hover:border-[#2563EB]/40 hover:text-[#2563EB] cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-4 top-16 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl lg:absolute lg:right-0 lg:top-11">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
            <p className="text-sm font-bold text-[#111827]">
              Notifications ({unreadCount})
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E7EB]">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#64748B]">
                No notifications yet.
              </p>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={n.targetUrl}
                  onClick={() => {
                    if (!n.isRead) void handleMarkRead(n.id);
                    setOpenPath(null);
                  }}
                  className={`block px-4 py-3 transition hover:bg-[#F4F6FA] ${
                    !n.isRead ? "bg-[#EFF6FF]/60" : "bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#111827]">
                      {n.title}
                    </p>
                    {!n.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {n.message}
                  </p>
                  <p className="mt-1 text-[10px] text-[#64748B]">
                    {formatIstDateTime(n.createdAt)}
                  </p>
                </Link>
              ))
            )}
          </div>

          <div className="border-t border-[#E5E7EB] px-4 py-2.5 text-center">
            <Link
              href="/admin/notifications"
              onClick={() => setOpenPath(null)}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View full notification history →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
