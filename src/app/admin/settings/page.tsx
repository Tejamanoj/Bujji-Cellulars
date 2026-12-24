"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { StoreSettingsRecord } from "@/types/domain";

export default function AdminSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<StoreSettingsRecord>({
    storeName: "Bujji Cellulars",
    upiId: "",
    upiDisplayName: "Bujji Cellulars",
    freeDeliveryAbove: 2000,
    standardDeliveryFee: 99,
    storeAddress: "",
    storePhone: "",
    storeEmail: "",
  });

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState("");
  const [settingsErr, setSettingsErr] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rotatingPw, setRotatingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  const [cleaning, setCleaning] = useState(false);
  const [cleanupMsg, setCleanupMsg] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          router.replace("/admin/login");
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { settings: StoreSettingsRecord };
          setSettings(data.settings);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsErr("");
    setSettingsMsg("");
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSettingsErr(data.error || "Failed to update store settings.");
      } else {
        setSettingsMsg("Store settings saved and live cache invalidated.");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr("");
    setPwMsg("");
    if (newPassword !== confirmPassword) {
      setPwErr("New password and confirmation do not match.");
      return;
    }
    setRotatingPw(true);
    try {
      const res = await fetch("/api/admin/security/rotate-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setPwErr(data.error || "Could not update password.");
      } else {
        setPwMsg(data.message || "Password updated. Redirecting to login...");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setTimeout(() => router.replace("/admin/login"), 1200);
      }
    } finally {
      setRotatingPw(false);
    }
  };

  const handleReleaseExpired = async () => {
    setCleaning(true);
    setCleanupMsg("");
    try {
      const res = await fetch("/api/admin/inventory/release-expired", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxAgeMinutes: 30 }),
      });
      const data = (await res.json()) as { releasedOrders?: number; error?: string };
      if (!res.ok) {
        setCleanupMsg(data.error || "Cleanup failed.");
      } else {
        setCleanupMsg(
          `Released ${data.releasedOrders ?? 0} expired pending order reservation(s).`
        );
      }
    } finally {
      setCleaning(false);
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Store Configuration &amp; Security
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Settings
        </h1>
      </div>

      {/* Store Business Details */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-[#111827]">
            Business &amp; UPI Details
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Store Name
            </label>
            <input
              required
              value={settings.storeName}
              onChange={(e) =>
                setSettings((s) => ({ ...s, storeName: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              UPI Display Name
            </label>
            <input
              required
              value={settings.upiDisplayName}
              onChange={(e) =>
                setSettings((s) => ({ ...s, upiDisplayName: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Store UPI ID
            </label>
            <input
              required
              value={settings.upiId}
              onChange={(e) =>
                setSettings((s) => ({ ...s, upiId: e.target.value }))
              }
              placeholder="yourshop@upi"
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm font-mono focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Support Phone
            </label>
            <input
              required
              value={settings.storePhone}
              onChange={(e) =>
                setSettings((s) => ({ ...s, storePhone: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Support Email
            </label>
            <input
              required
              type="email"
              value={settings.storeEmail}
              onChange={(e) =>
                setSettings((s) => ({ ...s, storeEmail: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">
                Free Delivery ≥ ₹
              </label>
              <input
                required
                type="number"
                min={0}
                value={settings.freeDeliveryAbove}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    freeDeliveryAbove: Number(e.target.value),
                  }))
                }
                className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">
                Delivery Fee ₹
              </label>
              <input
                required
                type="number"
                min={0}
                value={settings.standardDeliveryFee}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    standardDeliveryFee: Number(e.target.value),
                  }))
                }
                className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Store Address
            </label>
            <input
              required
              value={settings.storeAddress}
              onChange={(e) =>
                setSettings((s) => ({ ...s, storeAddress: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {settingsErr && (
          <p className="flex items-center gap-2 text-xs font-medium text-red-600">
            <AlertCircle className="h-4 w-4" />
            {settingsErr}
          </p>
        )}
        {settingsMsg && (
          <p className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {settingsMsg}
          </p>
        )}

        <Button type="submit" disabled={savingSettings}>
          {savingSettings ? "Saving..." : "Save Business Details"}
        </Button>
      </form>

      {/* Change Admin Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-[#111827]">
            Change Admin Password
          </h2>
        </div>
        <p className="text-xs text-[#64748B]">
          Requires at least 12 characters with an uppercase letter and a number.
          Your current session will be cleared immediately after rotation.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={12}
            placeholder="New password (12+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={12}
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {pwErr && (
          <p className="flex items-center gap-2 text-xs font-medium text-red-600">
            <AlertCircle className="h-4 w-4" />
            {pwErr}
          </p>
        )}
        {pwMsg && (
          <p className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {pwMsg}
          </p>
        )}

        <Button type="submit" variant="secondary" disabled={rotatingPw}>
          {rotatingPw ? "Rotating..." : "Update Admin Password"}
        </Button>
      </form>

      {/* On-Demand Inventory Reservation Cleanup */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#111827]">
          Inventory Reservation Cleanup
        </h2>
        <p className="text-xs text-[#64748B]">
          Vercel Hobby runs the automatic cleanup cron once per day. Use this
          button anytime to safely release stock reserved by{" "}
          <strong>PENDING_PAYMENT</strong> orders older than 30 minutes.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={cleaning}
            onClick={handleReleaseExpired}
          >
            <RefreshCw className={`h-4 w-4 ${cleaning ? "animate-spin" : ""}`} />
            {cleaning ? "Cleaning..." : "Release Expired Reservations"}
          </Button>
          {cleanupMsg && (
            <span className="text-xs font-medium text-emerald-700">
              {cleanupMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
