"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Download,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatINR } from "@/lib/utilities/cn";
import type { BusinessReportData, ReportPreset } from "@/lib/reports/business-reports";
import type { ExportDatasetType } from "@/lib/reports/export-security";

const PRESETS: { id: ReportPreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "Last 7 Days" },
  { id: "month", label: "This Month" },
  { id: "year", label: "This Year" },
  { id: "custom", label: "Custom" },
];

const EXPORT_TYPES: { id: ExportDatasetType; label: string }[] = [
  { id: "orders", label: "Customer Orders" },
  { id: "repairs", label: "Repair Bookings" },
  { id: "inventory", label: "Product Inventory" },
  { id: "payments", label: "Payment Transactions" },
  { id: "refunds", label: "Refund Records" },
  { id: "daily_sales", label: "Daily Sales (IST)" },
  { id: "monthly_sales", label: "Monthly Sales (IST)" },
];

export default function AdminReportsPage() {
  const [preset, setPreset] = useState<ReportPreset>("month");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [report, setReport] = useState<BusinessReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [exportType, setExportType] = useState<ExportDatasetType>("orders");
  const [exportFormat, setExportFormat] = useState<"xlsx" | "csv">("xlsx");
  const [exportSearch, setExportSearch] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [exportErr, setExportErr] = useState("");

  const loadReport = async (
    nextPreset: ReportPreset,
    nextFrom = fromDate,
    nextTo = toDate
  ) => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ preset: nextPreset });
      if (nextPreset === "custom" && nextFrom && nextTo) {
        qs.set("from", nextFrom);
        qs.set("to", nextTo);
      }
      const res = await fetch(`/api/admin/reports?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error || "Failed to load business report.");
        return;
      }
      setReport((await res.json()) as BusinessReportData);
    } catch {
      setError("Network error loading reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadReport("month");
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportMsg("");
    setExportErr("");
    setExportBusy(true);
    try {
      const res = await fetch("/api/admin/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: exportType,
          format: exportFormat,
          preset,
          from: preset === "custom" ? fromDate : null,
          to: preset === "custom" ? toDate : null,
          search: exportSearch || null,
          mfaCode,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setExportErr(body.error || "Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bujji-${exportType}.${exportFormat}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMfaCode("");
      setExportMsg("Report downloaded securely (audit logged).");
    } catch {
      setExportErr("Network error exporting report.");
    } finally {
      setExportBusy(false);
    }
  };

  const maxDaily = Math.max(
    1,
    ...(report?.dailySeries.map((d) => Math.max(d.netRevenue, d.repairRevenue)) || [1])
  );

  return (
    <div className="bb-admin bb-reports space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111827] flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-[#2563EB]" />
            Sales reports · IST
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Shop sales, verified UPI &amp; collected COD revenue, refunds, repair collections, and stock insights.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadReport(preset)}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-4">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setPreset(p.id);
              if (p.id !== "custom") void loadReport(p.id);
            }}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              preset === p.id
                ? "bg-[#2563EB] text-white"
                : "bg-[#F4F6FA] text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {p.label}
          </button>
        ))}

        {preset === "custom" && (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 rounded-xl border border-[#E5E7EB] px-2.5 text-xs"
            />
            <span className="text-xs text-[#64748B]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 rounded-xl border border-[#E5E7EB] px-2.5 text-xs"
            />
            <Button
              type="button"
              size="sm"
              disabled={!fromDate || !toDate}
              onClick={() => void loadReport("custom", fromDate, toDate)}
            >
              Apply
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white border border-[#E5E7EB]" />
          ))}
        </div>
      ) : report ? (
        <>
          {/* Revenue KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Today&apos;s Sales (IST)</p>
              <p className="mt-1 text-xl font-bold text-[#111827]">{formatINR(report.kpis.todaySales)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Weekly Sales (7d)</p>
              <p className="mt-1 text-xl font-bold text-[#111827]">{formatINR(report.kpis.weeklySales)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Monthly Revenue</p>
              <p className="mt-1 text-xl font-bold text-[#2563EB]">{formatINR(report.kpis.monthlyRevenue)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Yearly Revenue</p>
              <p className="mt-1 text-xl font-bold text-[#111827]">{formatINR(report.kpis.yearlyRevenue)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B] flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5 text-[#2563EB]" />UPI Verified</p>
              <p className="mt-1 text-lg font-bold text-[#111827]">{formatINR(report.kpis.upiCollections)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">COD Collected</p>
              <p className="mt-1 text-lg font-bold text-[#111827]">{formatINR(report.kpis.codCollections)}</p>
              <p>Shop sales {formatINR(report.kpis.shopCollections)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B] flex items-center gap-1"><Wrench className="h-3.5 w-3.5 text-emerald-600" />Repair Revenue (Collected)</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">{formatINR(report.kpis.repairRevenueCollected)}</p>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Refunds Issued</p>
              <p className="mt-1 text-lg font-bold text-red-600">{formatINR(report.kpis.refundAmount)}</p>
            </div>
          </div>

          {/* Operational Counters */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 flex items-center gap-3">
              <ShoppingCart className="h-5 w-5 text-[#2563EB]" />
              <div>
                <p className="text-xs text-[#64748B]">Orders (Cancelled)</p>
                <p className="text-sm font-bold text-[#111827]">{report.kpis.totalOrders} ({report.kpis.cancelledOrders})</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 flex items-center gap-3">
              <Wrench className="h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-xs text-[#64748B]">Completed Repairs</p>
                <p className="text-sm font-bold text-[#111827]">{report.kpis.completedRepairs}</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 flex items-center gap-3">
              <Wrench className="h-5 w-5 text-amber-500" />
              <div>
                <p className="text-xs text-[#64748B]">Pending Repairs</p>
                <p className="text-sm font-bold text-[#111827]">{report.kpis.pendingRepairs}</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 flex items-center gap-3">
              <Package className="h-5 w-5 text-red-500" />
              <div>
                <p className="text-xs text-[#64748B]">Low Stock SKUs</p>
                <p className="text-sm font-bold text-[#111827]">{report.kpis.lowStockCount}</p>
              </div>
            </div>
          </div>

          {/* Lightweight SVG Daily Revenue Chart */}
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6">
            <h2 className="text-base font-bold text-[#111827]">
              Daily Sales &amp; Repair Revenue ({report.range.fromDate} → {report.range.toDate})
            </h2>
            {report.dailySeries.length === 0 ? (
              <p className="mt-4 text-sm text-[#64748B]">No verified sales recorded in this date range.</p>
            ) : (
              <div className="mt-4 flex items-end gap-2 overflow-x-auto pb-2 h-44">
                {report.dailySeries.map((d) => {
                  const salesPct = Math.max(4, Math.round((Math.max(0, d.netRevenue) / maxDaily) * 100));
                  const repairPct = d.repairRevenue > 0 ? Math.max(4, Math.round((d.repairRevenue / maxDaily) * 100)) : 0;
                  return (
                    <div key={d.date} className="flex min-w-10 flex-col items-center gap-1" title={`${d.date}: Sales ${formatINR(d.netRevenue)}, Repairs ${formatINR(d.repairRevenue)}`}>
                      <div className="flex h-32 items-end gap-1">
                        <div className="w-3 rounded-t-md bg-[#2563EB]" style={{ height: `${salesPct}%` }} />
                        {repairPct > 0 && (
                          <div className="w-3 rounded-t-md bg-emerald-500" style={{ height: `${repairPct}%` }} />
                        )}
                      </div>
                      <span className="text-[10px] text-[#64748B]">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-2 flex gap-4 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" />Net Product Sales</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />Collected Repair Revenue</span>
            </div>
          </div>

          {/* Best Sellers & Low Stock */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-base font-bold text-[#111827]">Best-Selling Products</h2>
              {report.bestSellingProducts.length === 0 ? (
                <p className="mt-3 text-sm text-[#64748B]">No completed sales in range.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#E5E7EB] text-sm">
                  {report.bestSellingProducts.map((p) => (
                    <div key={p.productName} className="flex items-center justify-between py-2.5">
                      <span className="font-medium text-[#111827] truncate pr-3">{p.productName}</span>
                      <span className="shrink-0 text-xs text-[#64748B]">{p.quantitySold} sold &bull; <strong className="text-[#111827]">{formatINR(p.revenue)}</strong></span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-base font-bold text-[#111827]">Low-Stock Products</h2>
              {report.lowStockProducts.length === 0 ? (
                <p className="mt-3 text-sm text-emerald-700">All active products are healthy.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#E5E7EB] text-sm">
                  {report.lowStockProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5">
                      <span className="font-medium text-[#111827] truncate pr-3">{p.name}</span>
                      <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        {p.stockQuantity} / {p.lowStockThreshold}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}

      {/* MFA-Protected Excel / CSV Export */}
      <form
        onSubmit={handleExport}
        className="rounded-3xl border border-[#E5E7EB] bg-white p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Download className="h-5 w-5 text-[#2563EB]" />
          <h2 className="text-lg font-bold text-[#111827]">
            Secure Excel &amp; CSV Export (MFA Required)
          </h2>
        </div>
        <p className="text-xs text-[#64748B]">
          Excludes passwords, MFA secrets, tokens, and private image URLs. Formula-injection protected. Every download is audit logged.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={exportType}
            onChange={(e) => setExportType(e.target.value as ExportDatasetType)}
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm"
          >
            {EXPORT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as "xlsx" | "csv")}
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm"
          >
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="csv">CSV (.csv)</option>
          </select>
          <input
            value={exportSearch}
            onChange={(e) => setExportSearch(e.target.value)}
            placeholder="Optional search filter..."
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm"
          />
          <input
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="6-digit MFA code"
            required
            className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm font-mono"
          />
        </div>

        {exportMsg && <p className="text-xs font-medium text-emerald-700">{exportMsg}</p>}
        {exportErr && <p className="text-xs font-medium text-red-600">{exportErr}</p>}

        <Button type="submit" disabled={exportBusy || mfaCode.trim().length < 6}>
          <Download className="h-4 w-4" />
          {exportBusy ? "Generating..." : "Verify MFA & Download"}
        </Button>
      </form>
    </div>
  );
}
