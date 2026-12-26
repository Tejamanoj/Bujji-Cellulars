"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  LogOut,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  ALLOWED_SESSION_TIMEOUT_MINUTES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  formatIstDateTime,
  type AdminNotificationPreferences,
} from "@/lib/notifications/types";
import {
  clearAppBadgeSafely,
  isAppBadgeSupported,
  syncAppBadge,
} from "@/lib/notifications/app-badge";

interface PushDeviceRow {
  id: string;
  deviceLabel: string | null;
  allowGenericWhenLoggedOut: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

interface SessionRow {
  id: string;
  deviceLabel: string;
  issuedAt: string;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export function AdminNotificationAndSessionSettings({
  section = "Alerts",
}: {
  section?: "Alerts" | "Sessions";
}) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<AdminNotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [devices, setDevices] = useState<PushDeviceRow[]>([]);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [permission, setPermission] = useState<string>("default");
  const [allowTrustedLoggedOut, setAllowTrustedLoggedOut] = useState(false);

  const [timeoutMinutes, setTimeoutMinutes] = useState(30);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [pRes, dRes, sRes] = await Promise.all([
        section === "Alerts"
          ? fetch("/api/admin/notifications/preferences", { cache: "no-store" })
          : null,
        section === "Alerts"
          ? fetch("/api/admin/notifications/subscriptions", {
              cache: "no-store",
            })
          : null,
        section === "Sessions"
          ? fetch("/api/admin/session", { cache: "no-store" })
          : null,
      ]);
      if (pRes?.ok) {
        const data = (await pRes.json()) as {
          preferences: AdminNotificationPreferences;
        };
        setPrefs(data.preferences);
      }
      if (dRes?.ok) {
        const data = (await dRes.json()) as {
          devices: PushDeviceRow[];
          vapidPublicKey: string | null;
        };
        setDevices(data.devices || []);
        setVapidPublicKey(data.vapidPublicKey);
      }
      if (sRes?.ok) {
        const data = (await sRes.json()) as {
          timeoutMinutes: number;
          sessions: SessionRow[];
        };
        setTimeoutMinutes(data.timeoutMinutes);
        setSessions(data.sessions || []);
      }
    } catch {
      // Ignore transient load error
    }
  }, [section]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (typeof window !== "undefined" && "Notification" in window) {
        setPermission(Notification.permission);
      }
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const handleSavePrefs = async () => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) setErr("Failed to save notification settings.");
      else setMsg("Notification settings saved.");
    } finally {
      setBusy(false);
    }
  };

  const handleEnablePush = async () => {
    setMsg("");
    setErr("");
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setErr("Web Push notifications are not supported in this browser.");
      return;
    }
    if (!vapidPublicKey) {
      setErr(
        "VAPID public key is not configured yet on the server. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setErr("Browser notification permission was not granted.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          vapidPublicKey,
        ) as BufferSource,
      });
      const json = sub.toJSON();
      const saveRes = await fetch("/api/admin/notifications/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          deviceLabel: navigator.userAgent.includes("Mobile")
            ? "Mobile Device"
            : "Desktop Browser",
          allowGenericWhenLoggedOut: allowTrustedLoggedOut,
        }),
      });
      if (!saveRes.ok) {
        const body = (await saveRes.json()) as { error?: string };
        setErr(body.error || "Could not register push device.");
      } else {
        setMsg("Push notifications enabled on this device.");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async (mode: "push" | "badge" = "push") => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = (await res.json()) as {
        sent?: number;
        badgeCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setErr(data.error || "Failed to send test notification.");
      } else if (mode === "badge") {
        const target = Math.max(1, data.badgeCount ?? 1);
        const localOk = await syncAppBadge(target);
        setMsg(
          `Badge test sent (${target}) to ${data.sent ?? 0} device(s)${
            localOk
              ? " and updated on this device."
              : isAppBadgeSupported()
                ? "."
                : " (Home Screen Badging API is supported on installed iOS/Android/desktop PWAs)."
          }`,
        );
      } else {
        setMsg(`Test notification dispatched to ${data.sent ?? 0} device(s).`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClearBadge = async () => {
    await clearAppBadgeSafely();
    setMsg("App icon badge cleared on this device.");
  };

  const handleRemoveDevice = async (id: string) => {
    await fetch(`/api/admin/notifications/subscriptions?id=${id}`, {
      method: "DELETE",
    });
    if (devices.length <= 1) {
      await clearAppBadgeSafely();
    }
    await loadAll();
  };

  const handleSaveTimeout = async () => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeoutMinutes }),
      });
      if (!res.ok) setErr("Failed to update inactivity timeout.");
      else setMsg(`Admin inactivity timeout set to ${timeoutMinutes} minutes.`);
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutAll = async () => {
    setBusy(true);
    await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "LOGOUT_ALL" }),
    });
    router.replace("/admin/login?reason=timeout");
  };

  const handleRevokeSession = async (sessionId: string) => {
    await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REVOKE_ONE", sessionId }),
    });
    await loadAll();
  };

  const toggles: { key: keyof AdminNotificationPreferences; label: string }[] =
    [
      { key: "enabled", label: "Enable all notifications" },
      { key: "newOrders", label: "New orders" },
      { key: "codOrders", label: "COD orders" },
      { key: "repairBookings", label: "Repair bookings" },
      { key: "paymentVerification", label: "Payment verification" },
      { key: "orderCancellations", label: "Order cancellations" },
      { key: "refundRequests", label: "Refund requests" },
      { key: "inventoryAlerts", label: "Inventory alerts" },
      { key: "securityAlerts", label: "Security alerts" },
      { key: "soundEnabled", label: "Notification sounds" },
      { key: "pushEnabled", label: "Browser push notifications" },
    ];

  return (
    <div className="space-y-8">
      {section === "Alerts" && (
        <>
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#2563EB]" />
              <h2 className="text-lg font-bold text-[#111827]">
                Notification Settings
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {toggles.map((t) => (
                <label
                  key={t.key}
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] px-3.5 py-2.5 text-xs font-medium text-[#111827] cursor-pointer"
                >
                  <span>{t.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[t.key])}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, [t.key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>
              ))}
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#111827]">
                  Browser Permission:{" "}
                  <span className="uppercase text-[#2563EB]">{permission}</span>
                </span>
                <label className="inline-flex items-center gap-1.5 text-[#64748B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowTrustedLoggedOut}
                    onChange={(e) => setAllowTrustedLoggedOut(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#2563EB]"
                  />
                  Trusted device: allow generic alerts after auto-logout
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={handleEnablePush}
                >
                  <Smartphone className="h-4 w-4" />
                  Enable Notifications
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleSendTest("push")}
                >
                  <Send className="h-4 w-4" />
                  Send Test Notification
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleSendTest("badge")}
                >
                  Test Badge
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleClearBadge()}
                >
                  Clear Badge
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={handleSavePrefs}
                >
                  Save Notification Settings
                </Button>
              </div>
            </div>

            {devices.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#111827]">
                  Registered Push Devices ({devices.length})
                </p>
                {devices.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#111827]">
                        {d.deviceLabel || "Admin Device"}
                      </p>
                      <p className="text-[#64748B]">
                        {d.allowGenericWhenLoggedOut
                          ? "Trusted (generic alerts when logged out)"
                          : "Active session only"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveDevice(d.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {section === "Sessions" && (
        <>
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#2563EB]" />
              <h2 className="text-lg font-bold text-[#111827]">
                Security: Session Timeout &amp; Active Devices
              </h2>
            </div>
            <p className="text-xs text-[#64748B]">
              Admin sessions expire automatically after inactivity (default 30
              min) and enforce an absolute 8-hour maximum lifetime. Customer
              sessions are not affected.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={timeoutMinutes}
                onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
                className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
              >
                {ALLOWED_SESSION_TIMEOUT_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m < 60
                      ? `${m} minutes`
                      : `${m / 60} hour${m === 60 ? "" : "s"}`}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={handleSaveTimeout}
              >
                Save Timeout
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={handleLogoutAll}
              >
                <LogOut className="h-4 w-4 text-red-500" />
                Logout All Devices
              </Button>
            </div>

            {sessions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#111827]">
                  Active Admin Sessions ({sessions.length})
                </p>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#111827]">
                        {s.deviceLabel}{" "}
                        {s.isCurrent && (
                          <span className="ml-1 rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] text-[#2563EB]">
                            This device
                          </span>
                        )}
                      </p>
                      <p className="text-[#64748B]">
                        Last active: {formatIstDateTime(s.lastActivityAt)}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.id)}
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {err && (
        <p className="flex items-center gap-2 text-xs font-medium text-red-600">
          <AlertCircle className="h-4 w-4" />
          {err}
        </p>
      )}
      {msg && (
        <p className="flex items-center gap-2 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          {msg}
        </p>
      )}
    </div>
  );
}
