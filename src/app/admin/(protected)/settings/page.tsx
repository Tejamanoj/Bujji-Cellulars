"use client";
import { paymentWindowMinutes } from "@/lib/payment-rules";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  KeyRound,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wallet,
  Bell,
  Users,
  Database,
  Timer,
  Boxes,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import dynamic from "next/dynamic";
import { useSuperAdminSettings } from "./SettingsAccess";
import type { StoreSettingsRecord } from "@/types/domain";

const loadingPanel = () => (
  <p role="status" className="p-4 text-sm">
    Loading section…
  </p>
);
const Notifications = dynamic(
  () =>
    import("@/components/admin/AdminNotificationAndSessionSettings").then(
      (m) => m.AdminNotificationAndSessionSettings,
    ),
  { loading: loadingPanel },
);
const Backups = dynamic(
  () =>
    import("@/components/admin/AdminBackupAndStorageSettings").then(
      (m) => m.AdminBackupAndStorageSettings,
    ),
  { loading: loadingPanel },
);
const Staff = dynamic(
  () => import("./ShopOwnerForm").then((m) => m.ShopOwnerForm),
  { loading: loadingPanel },
);

const sections = [
  ["Store", Settings],
  ["Payments", Wallet],
  ["Social links", Globe],
  ["Security", ShieldCheck],
  ["Alerts", Bell],
  ["Sessions", Timer],
  ["Stock", Boxes],
  ["Staff", Users],
  ["Backups", Database],
] as const;
type Section = (typeof sections)[number][0];

export default function AdminSettingsPage() {
  const superAdmin = useSuperAdminSettings();
  const [section, setSection] = useState<Section>("Store");
  const [saved, setSaved] = useState<StoreSettingsRecord | null>(null);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<StoreSettingsRecord>({
    storeName: "Bujji Cellulars",
    upiId: "",
    upiDisplayName: "Bujji Cellulars",
    upiEnabled: true,
    codEnabled: true,
    paymentInstructions: "",
    maxCodAmount: 25000,
    codFee: 0,
    codEligibleLocations: "",
    instagramUrl: "",
    instagramEnabled: false,
    facebookUrl: "",
    facebookEnabled: false,
    youtubeUrl: "",
    youtubeEnabled: false,
    freeDeliveryAbove: 2000,
    standardDeliveryFee: 99,
    storeAddress: "",
    storePhone: "",
    storeEmail: "",
  });
  const [mfaCodeForUpi, setMfaCodeForUpi] = useState("");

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

  const [mfaQr, setMfaQr] = useState("");
  const [mfaSecret, setMfaSecret] = useState("");
  const [mfaVerifyCode, setMfaVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState("");
  const [mfaErr, setMfaErr] = useState("");

  const handleStartMfa = async () => {
    setMfaErr("");
    setMfaMsg("");
    setRecoveryCodes([]);
    setMfaBusy(true);
    try {
      const res = await fetch("/api/admin/security/mfa/enroll", {
        method: "POST",
      });
      const data = (await res.json()) as {
        qrDataUrl?: string;
        secret?: string;
        error?: string;
      };
      if (!res.ok) {
        setMfaErr(data.error || "Unable to start MFA enrollment.");
      } else {
        setMfaQr(data.qrDataUrl || "");
        setMfaSecret(data.secret || "");
      }
    } catch {
      setMfaErr("Could not confirm the change. Check your connection and refresh.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaErr("");
    setMfaMsg("");
    setMfaBusy(true);
    try {
      const res = await fetch("/api/admin/security/mfa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: mfaVerifyCode }),
      });
      const data = (await res.json()) as {
        recoveryCodes?: string[];
        error?: string;
      };
      if (!res.ok) {
        setMfaErr(data.error || "Invalid 6-digit code.");
      } else {
        setMfaMsg(
          "Two-factor authentication is now enabled. Save your recovery codes!",
        );
        setRecoveryCodes(data.recoveryCodes || []);
        setMfaQr("");
        setMfaSecret("");
        setMfaVerifyCode("");
      }
    } catch {
      setMfaErr("Could not confirm the change. Check your connection and refresh.");
    } finally {
      setMfaBusy(false);
    }
  };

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
          setSaved(data.settings);
        }
      })
      .catch(() => setSaved(null))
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
        body: JSON.stringify({
          ...settings,
          ...(mfaCodeForUpi.trim() ? { mfaCode: mfaCodeForUpi.trim() } : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSettingsErr(data.error || "Failed to update store settings.");
      } else {
        setMfaCodeForUpi("");
        setSaved(settings);
        setSettingsMsg("Settings saved.");
      }
    } catch {
      setSettingsErr("Could not confirm the change. Check your connection and refresh.");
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
    } catch {
      setPwErr("Could not confirm the change. Check your connection and refresh.");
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
        body: JSON.stringify({ maxAgeMinutes: paymentWindowMinutes }),
      });
      const data = (await res.json()) as {
        releasedOrders?: number;
        error?: string;
      };
      if (!res.ok) {
        setCleanupMsg(data.error || "Cleanup failed.");
      } else {
        setCleanupMsg(
          `Released ${data.releasedOrders ?? 0} expired pending order reservation(s).`,
        );
      }
    } catch {
      setCleanupMsg("Could not confirm the change. Check your connection and refresh.");
    } finally {
      setCleaning(false);
    }
  };

  function selectSection(next: Section) {
    if (next === section || savingSettings) return;
    if (saved && settings !== saved) {
      if (!window.confirm("Discard unsaved changes and switch sections?"))
        return;
      setSettings(saved);
    }
    setMfaCodeForUpi("");
    setSettingsMsg("");
    setSettingsErr("");
    setSection(next);
  }

  return (
    <div className="bb-admin bb-settings mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">{superAdmin ? "Super admin" : "Store settings"}</h1>
      <div className="grid items-start gap-5 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="grid grid-cols-3 gap-1 rounded-2xl border border-blue-100 bg-white p-2 shadow-sm lg:sticky lg:top-20 lg:grid-cols-1"
        >
          {sections.map(([label, Icon]) => {
            if (!superAdmin && (label === "Staff" || label === "Backups"))
              return null;
            return (
              <button
                type="button"
                key={label}
                disabled={savingSettings}
                aria-pressed={section === label}
                onClick={() => selectSection(label)}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-semibold sm:text-sm lg:flex-row lg:justify-start lg:gap-3 lg:px-3 ${section === label ? "bg-[#092779] text-white" : "text-slate-600 hover:bg-blue-50"}`}
              >
                <Icon size={17} aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </nav>
        <section aria-label={section} className="min-w-0 space-y-4">
          <div className="bb-section-label">Settings / {section}</div>
          {superAdmin && section === "Staff" && <Staff />}
          {superAdmin && section === "Backups" && <Backups />}
          {(section === "Alerts" || section === "Sessions") && (
            <Notifications key={section} section={section} />
          )}
          {["Store", "Payments", "Social links"].includes(section) &&
            !saved && (
              <p role="status">
                {loading
                  ? "Loading settings…"
                  : "Could not load settings. Refresh to retry."}
              </p>
            )}
          {saved && section === "Store" && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5"
            >
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-lg font-bold text-[#111827]">
                  Store &amp; delivery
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
                      setSettings((s) => ({
                        ...s,
                        storeAddress: e.target.value,
                      }))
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
                {savingSettings ? "Saving..." : "Save Store Settings"}
              </Button>
            </form>
          )}
          {saved && section === "Payments" && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5"
            >
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-lg font-bold text-[#111827]">
                  Payment Settings (UPI &amp; COD)
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111827]">
                    UPI Display Name
                  </label>
                  <input
                    required
                    value={settings.upiDisplayName}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        upiDisplayName: e.target.value,
                      }))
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
              </div>
              <div className="flex flex-wrap gap-6 text-sm">
                <label className="inline-flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.upiEnabled !== false}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        upiEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                  Enable Direct UPI
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.codEnabled !== false}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        codEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                  Enable Cash on Delivery (COD)
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111827]">
                    Max COD Order Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.maxCodAmount ?? 25000}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        maxCodAmount: Number(e.target.value),
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111827]">
                    COD Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.codFee ?? 0}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        codFee: Number(e.target.value),
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#111827]">
                    COD Eligible PIN Codes / Cities (comma separated — required
                    for Home Delivery COD)
                  </label>
                  <input
                    value={settings.codEligibleLocations || ""}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        codEligibleLocations: e.target.value,
                      }))
                    }
                    placeholder="e.g. 522414, Dachepalli"
                    className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#111827]">
                    UPI Payment Instructions (shown on Checkout)
                  </label>
                  <input
                    value={settings.paymentInstructions || ""}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        paymentInstructions: e.target.value,
                      }))
                    }
                    placeholder="Please pay the exact amount and upload the successful screenshot."
                    className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-amber-900">
                    Fresh Authenticator Code (Required only when changing Shop
                    UPI ID or Display Name)
                  </p>
                  <input
                    type="text"
                    maxLength={6}
                    value={mfaCodeForUpi}
                    onChange={(e) => setMfaCodeForUpi(e.target.value)}
                    placeholder="6-digit TOTP code"
                    className="h-10 w-44 rounded-xl border border-amber-300 bg-white px-3 text-center font-mono text-sm tracking-widest focus:border-[#2563EB] focus:outline-none"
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
                {savingSettings ? "Saving..." : "Save Payment Settings"}
              </Button>
            </form>
          )}
          {saved && section === "Social links" && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-5"
            >
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-[#2563EB]" />
                <h2 className="text-lg font-bold text-[#111827]">
                  Social Media Settings
                </h2>
              </div>
              <p className="text-xs text-[#64748B]">
                Only official HTTPS profile URLs are accepted. Empty or disabled
                links are automatically hidden from the website footer without
                redeploying.
              </p>

              {[
                {
                  key: "instagram" as const,
                  label: "Instagram Profile URL",
                  placeholder: "https://www.instagram.com/yourhandle",
                  url: settings.instagramUrl || "",
                  enabled: Boolean(settings.instagramEnabled),
                },
                {
                  key: "facebook" as const,
                  label: "Facebook Page URL",
                  placeholder: "https://www.facebook.com/yourpage",
                  url: settings.facebookUrl || "",
                  enabled: Boolean(settings.facebookEnabled),
                },
                {
                  key: "youtube" as const,
                  label: "YouTube Channel URL (Optional)",
                  placeholder: "https://www.youtube.com/@yourchannel",
                  url: settings.youtubeUrl || "",
                  enabled: Boolean(settings.youtubeEnabled),
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#111827]">
                        {item.label}
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              [`${item.key}Enabled`]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#2563EB]"
                        />
                        Show
                      </label>
                    </div>
                    <input
                      type="url"
                      value={item.url}
                      placeholder={item.placeholder}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          [`${item.key}Url`]: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  {item.url && item.url.startsWith("https://") && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Preview
                    </a>
                  )}
                </div>
              ))}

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
                {savingSettings ? "Saving..." : "Save Social Media Settings"}
              </Button>
            </form>
          )}
          {section === "Security" && (
            <>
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
                  Requires at least 12 characters with an uppercase letter and a
                  number. Your current session will be cleared immediately after
                  rotation.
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

              {/* Two-Factor Authentication (TOTP MFA) */}
              <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
                  <h2 className="text-lg font-bold text-[#111827]">
                    Two-Factor Authentication (TOTP MFA)
                  </h2>
                </div>
                <p className="text-xs text-[#64748B]">
                  Protect your admin dashboard with Google Authenticator, Authy,
                  or any TOTP app. Once enabled, full admin sessions are only
                  issued after MFA verification succeeds.
                </p>

                {!mfaQr && recoveryCodes.length === 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={mfaBusy}
                    onClick={handleStartMfa}
                  >
                    {mfaBusy
                      ? "Preparing..."
                      : "Enable / Rotate Authenticator App"}
                  </Button>
                )}

                {mfaQr && (
                  <form
                    onSubmit={handleConfirmMfa}
                    className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mfaQr}
                        alt="TOTP QR Code"
                        className="h-44 w-44 rounded-xl border border-[#E5E7EB] bg-white p-2"
                      />
                      <div className="space-y-2 text-xs text-[#111827]">
                        <p className="font-semibold">
                          1. Scan this QR code in your authenticator app.
                        </p>
                        <p className="text-[#64748B]">
                          Manual key:{" "}
                          <code className="rounded bg-white px-2 py-0.5 font-mono">
                            {mfaSecret}
                          </code>
                        </p>
                        <p className="font-semibold pt-2">
                          2. Enter the 6-digit code to activate:
                        </p>
                        <div className="flex gap-2">
                          <input
                            required
                            value={mfaVerifyCode}
                            onChange={(e) => setMfaVerifyCode(e.target.value)}
                            placeholder="123456"
                            maxLength={6}
                            className="h-10 w-36 rounded-xl border border-[#E5E7EB] bg-white px-3 text-center font-mono text-sm tracking-widest focus:border-[#2563EB] focus:outline-none"
                          />
                          <Button type="submit" disabled={mfaBusy}>
                            {mfaBusy ? "Checking..." : "Activate MFA"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}

                {recoveryCodes.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                    <p className="text-xs font-bold text-amber-900">
                      Save these one-time recovery codes now (they will not be
                      shown again):
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {recoveryCodes.map((c) => (
                        <code
                          key={c}
                          className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-[#111827]"
                        >
                          {c}
                        </code>
                      ))}
                    </div>
                  </div>
                )}

                {mfaErr && (
                  <p className="flex items-center gap-2 text-xs font-medium text-red-600">
                    <AlertCircle className="h-4 w-4" />
                    {mfaErr}
                  </p>
                )}
                {mfaMsg && (
                  <p className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    {mfaMsg}
                  </p>
                )}
              </div>
            </>
          )}
          {section === "Stock" && (
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#111827]">
                Inventory Reservation Cleanup
              </h2>
              <p className="text-xs text-[#64748B]">
                Release stock reserved for unpaid orders older than {paymentWindowMinutes} minutes
                with no payment proof.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  disabled={cleaning}
                  onClick={handleReleaseExpired}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${cleaning ? "animate-spin" : ""}`}
                  />
                  {cleaning ? "Cleaning..." : "Release Expired Reservations"}
                </Button>
                {cleanupMsg && (
                  <span className="text-xs font-medium text-emerald-700">
                    {cleanupMsg}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
