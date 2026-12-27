"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  HardDrive,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatIstDateTime } from "@/lib/notifications/types";

interface BackupRunRow {
  id: string;
  triggerType: string;
  status: string;
  retentionTier: string;
  fileName?: string | null;
  sizeBytes?: number | null;
  errorMessage?: string | null;
  startedAt: string;
}

interface StorageUsageRow {
  provider: "NEON" | "CLOUDINARY";
  available: boolean;
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  note?: string;
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminBackupAndStorageSettings() {
  const [backups, setBackups] = useState<BackupRunRow[]>([]);
  const [lastSuccess, setLastSuccess] = useState<BackupRunRow | null>(null);
  const [nextScheduled, setNextScheduled] = useState<string>("");
  const [mfaCode, setMfaCode] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState("");
  const [backupErr, setBackupErr] = useState("");

  const [neon, setNeon] = useState<StorageUsageRow | null>(null);
  const [cloudinary, setCloudinary] = useState<StorageUsageRow | null>(null);
  const [paymentDays, setPaymentDays] = useState(180);
  const [repairDays, setRepairDays] = useState(180);
  const [oldPayments, setOldPayments] = useState(0);
  const [oldRepairs, setOldRepairs] = useState(0);
  const [retentionMsg, setRetentionMsg] = useState("");

  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [retentionError, setRetentionError] = useState("");

  const loadAll = async () => {
    setLoading(true);
    setLoadError("");
    setRetentionMsg("");
    setRetentionError("");
    try {
      const [bRes, sRes] = await Promise.all([
        fetch("/api/admin/backups", { cache: "no-store", signal: AbortSignal.timeout(20000) }),
        fetch("/api/admin/storage", { cache: "no-store", signal: AbortSignal.timeout(20000) }),
      ]);
      if (!bRes.ok || !sRes.ok) throw new Error();
      const b = (await bRes.json()) as {
        history: BackupRunRow[];
        lastSuccess: BackupRunRow | null;
        nextScheduledAt: string;
      };
      setBackups(b.history || []);
      setLastSuccess(b.lastSuccess);
      setNextScheduled(b.nextScheduledAt || "");
      const s = (await sRes.json()) as {
        usage: { neon: StorageUsageRow; cloudinary: StorageUsageRow };
        retention: {
          paymentScreenshotRetentionDays: number;
          repairPhotoRetentionDays: number;
          eligiblePaymentScreenshots: number;
          eligibleRepairPhotos: number;
        };
      };
      setNeon(s.usage.neon);
      setCloudinary(s.usage.cloudinary);
      setPaymentDays(s.retention.paymentScreenshotRetentionDays);
      setRepairDays(s.retention.repairPhotoRetentionDays);
      setOldPayments(s.retention.eligiblePaymentScreenshots);
      setOldRepairs(s.retention.eligibleRepairPhotos);
    } catch {
      setLoadError("Could not load current backup and storage data. Refresh to retry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const handleManualBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupMsg("");
    setBackupErr("");
    setBackupBusy(true);
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaCode }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBackupErr(data.error || "Unable to trigger backup.");
      } else {
        setBackupMsg(data.message || "Backup queued.");
        setMfaCode("");
      }
    } catch {
      setBackupErr("Backup status unknown. Refresh the history before retrying.");
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSaveRetention = async () => {
    setRetentionMsg("");
    setRetentionError("");
    if (![paymentDays, repairDays].every(n => Number.isInteger(n) && n >= 30 && n <= 1825)) {
      setRetentionError("Enter whole numbers from 30 to 1825 days.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/storage/retention", {
        method: "PATCH",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentScreenshotRetentionDays: paymentDays,
          repairPhotoRetentionDays: repairDays,
        }),
      });
      if (!res.ok) {
        setRetentionError("Could not save the policy. Check your session and try again.");
        return;
      }
      await loadAll();
      setRetentionMsg("Retention policy saved.");
    } catch {
      setRetentionError("Save status unknown. Refresh to check your policy.");
    } finally {
      setSaving(false);
    }
  };

  const renderBar = (row: StorageUsageRow | null, title: string) => {
    if (!row) return null;
    const tone =
      row.percentUsed >= 95
        ? "bg-red-600"
        : row.percentUsed >= 85
        ? "bg-amber-500"
        : row.percentUsed >= 70
        ? "bg-yellow-500"
        : "bg-[#2563EB]";
    return (
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-[#111827]">{title}</span>
          <span className="text-xs font-bold text-[#111827]">
            {row.available ? `${row.percentUsed}%` : "Unavailable"}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white">
          <div className={`h-full transition-all ${tone}`} style={{ width: `${row.percentUsed}%` }} />
        </div>
        <p className="text-xs text-[#64748B]">
          {row.available
            ? `${formatMB(row.usedBytes)} / ${formatMB(row.limitBytes)} ${row.note ? `• ${row.note}` : ""}`
            : row.note}
        </p>
      </div>
    );
  };

  return (
    <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-6">
      {loading && <p role="status">Loading current settings…</p>}
      {loadError && <p role="alert" className="text-red-700">{loadError}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-[#111827]">
            Backup &amp; Data Management
          </h2>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={loading || saving} onClick={() => void loadAll()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {/* Status Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
        <div className="rounded-2xl border border-[#E5E7EB] p-4">
          <p className="text-xs text-[#64748B]">Last Successful Backup</p>
          <p className="mt-1 font-semibold text-[#111827]">
            {lastSuccess ? formatIstDateTime(lastSuccess.startedAt) : "Not run yet"}
          </p>
          {lastSuccess?.sizeBytes ? (
            <p className="text-xs text-[#64748B]">{formatMB(lastSuccess.sizeBytes)} encrypted</p>
          ) : null}
        </div>
        <div className="rounded-2xl border border-[#E5E7EB] p-4">
          <p className="text-xs text-[#64748B]">Next Scheduled Backup</p>
          <p className="mt-1 font-semibold text-[#111827]">
            {nextScheduled ? formatIstDateTime(nextScheduled) : "Daily 2:00 AM IST"}
          </p>
          <p className="text-xs text-[#64748B]">30 daily + 12 monthly</p>
        </div>
        <div className="rounded-2xl border border-[#E5E7EB] p-4">
          <p className="text-xs text-[#64748B]">Encryption &amp; Storage</p>
          <p className="mt-1 font-semibold text-emerald-700 flex items-center gap-1">
            <ShieldCheck className="h-4 w-4" />
            AES-256-GCM
          </p>
          <p className="text-xs text-[#64748B]">Private Google Drive (OAuth)</p>
        </div>
      </div>

      {/* Manual Backup Now */}
      <form onSubmit={handleManualBackup} className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#F4F6FA] p-4">
        <input
          value={mfaCode}
          onChange={(e) => setMfaCode(e.target.value)}
          placeholder="6-digit MFA code"
          className="h-9 w-40 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-mono"
        />
        <Button type="submit" size="sm" disabled={backupBusy || mfaCode.trim().length < 6}>
          {backupBusy ? "Queuing..." : "Manual Backup Now"}
        </Button>
        {backupMsg && <span className="text-xs font-medium text-emerald-700">{backupMsg}</span>}
        {backupErr && <span className="text-xs font-medium text-red-600">{backupErr}</span>}
      </form>

      {/* Storage Usage Gauges */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-[#111827] flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[#2563EB]" />
          Free-Tier Storage Monitoring (Alerts at 70%, 85%, 95%)
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {renderBar(neon, "Neon PostgreSQL (512 MB Free)")}
          {renderBar(cloudinary, "Cloudinary Storage / Credits")}
        </div>
      </div>

      {/* Retention Policy */}
      <div className="space-y-3 rounded-2xl border border-[#E5E7EB] p-4">
        <h3 className="text-sm font-bold text-[#111827]">
          Sensitive Media Retention Policy (Manual Approval Only)
        </h3>
        <p className="text-xs text-[#64748B]">
          Orders, financial records, repair history, and inventory logs are never auto-deleted.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#111827]">Payment screenshots (days)</span>
            <input
              type="number"
              disabled={loading || saving || !!loadError}
              min={30}
              max={1825}
              value={paymentDays}
              onChange={(e) => setPaymentDays(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#E5E7EB] px-3"
            />
            <span className="text-[#64748B]">{oldPayments} older than policy</span>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#111827]">Repair photos (days)</span>
            <input
              type="number"
              disabled={loading || saving || !!loadError}
              min={30}
              max={1825}
              value={repairDays}
              onChange={(e) => setRepairDays(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#E5E7EB] px-3"
            />
            <span className="text-[#64748B]">{oldRepairs} older than policy</span>
          </label>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" size="sm" variant="outline" disabled={loading || saving || !!loadError} onClick={() => void handleSaveRetention()}>
            Save Retention Policy
          </Button>
          {retentionError && <span role="alert" className="text-xs text-red-700">{retentionError}</span>}
          {retentionMsg && <span className="text-xs text-emerald-700">{retentionMsg}</span>}
        </div>
      </div>

      {/* Backup History */}
      <div>
        <h3 className="mb-2 text-sm font-bold text-[#111827]">Backup History</h3>
        {backups.length === 0 ? (
          <p className="rounded-xl bg-[#F4F6FA] p-4 text-xs text-[#64748B] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            No backups recorded yet. Complete Google Drive OAuth setup to activate the 2:00 AM IST schedule.
          </p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] rounded-2xl border border-[#E5E7EB] text-xs">
            {backups.slice(0, 10).map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span className="font-medium text-[#111827]">{b.fileName || b.triggerType}</span>
                <span className="text-[#64748B]">
                  {b.status === "SUCCESS" ? (
                    <span className="font-semibold text-emerald-700">SUCCESS</span>
                  ) : (
                    <span className="font-semibold text-red-600">{b.status}</span>
                  )}{" "}
                  &bull; {formatIstDateTime(b.startedAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
