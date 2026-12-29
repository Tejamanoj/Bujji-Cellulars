"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Boxes,
  Plus,
  ReceiptIndianRupee,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wrench,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { formatINR } from "@/lib/utilities/cn";

interface DailySummary {
  lowStockProducts: number;
  totalCustomers: number;
  pendingRepairs: number;
  pendingOrders: number;
  onlineSales: number;
  shopSales: number;
  repairCollections: number;
  cashReceived: number;
  upiReceived: number;
  cardReceived: number;
  refunds: number;
  pendingPaymentsCount: number;
  totalCollections: number;
  estimatedGrossProfit: number | null;
}

let cachedSummary: { data: DailySummary; ts: number } | null = null;
const SUMMARY_TTL_MS = 20_000;

export default function AdminDashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<DailySummary | null>(() => cachedSummary?.data ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (cachedSummary && Date.now() - cachedSummary.ts < SUMMARY_TTL_MS) {
      return;
    }
    const controller = new AbortController();
    fetch("/api/admin/summary", { cache: "no-store", signal: controller.signal })
      .then(async res => {
        if (res.status === 401 || res.status === 403) {
          cachedSummary = null;
          router.replace("/admin/login");
          return;
        }
        if (!res.ok) throw new Error();
        const body = (await res.json()) as DailySummary;
        cachedSummary = { data: body, ts: Date.now() };
        if (!controller.signal.aborted) setSummary(body);
      })
      .catch(() => { if (!controller.signal.aborted && !cachedSummary) setFailed(true); });
    return () => controller.abort();
  }, [router]);

  const cards = [
    {
      label: "Quick Sale",
      sub: "Walk-in bill & receipt",
      href: "/admin/quick-sale",
      icon: ReceiptIndianRupee,
      primary: true,
    },
    {
      label: "Add Product",
      sub: "Photo, price & stock",
      href: "/admin/products/new",
      icon: Plus,
      primary: false,
    },
    {
      label: "Update Stock",
      sub: `${summary?.lowStockProducts ?? "…"} low stock`,
      href: "/admin/inventory",
      icon: Boxes,
      primary: false,
    },
    {
      label: "New Orders",
      sub: `${summary?.pendingOrders ?? "…"} pending`,
      href: "/admin/orders",
      icon: ShoppingCart,
      primary: false,
    },
    {
      label: "Check Payment",
      sub: `${summary?.pendingPaymentsCount ?? "…"} to check`,
      href: "/admin/orders",
      icon: ShieldCheck,
      primary: false,
    },
    {
      label: "Add Repair",
      sub: `${summary?.pendingRepairs ?? "…"} active repairs`,
      href: "/admin/repairs",
      icon: Wrench,
      primary: false,
    },
    {
      label: "Customers",
      sub: `${summary?.totalCustomers ?? "…"} saved`,
      href: "/admin/customers",
      icon: Users,
      primary: false,
    },
    {
      label: "Sales Reports",
      sub: "Daily, monthly & Excel",
      href: "/admin/reports",
      icon: BarChart3,
      primary: false,
    },
  ];

  return (
    <div className="bb-admin bb-dashboard space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#071d54] sm:text-3xl">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Sales, collections and daily tasks
        </p>
      </div>

      {/* Today's Shop Summary */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#111827]">Today&apos;s Sales Summary</h2>
          <Link href="/admin/reports" className="text-xs font-semibold text-[#2563EB] hover:underline">
            Full Report →
          </Link>
        </div>

        {!summary ? (
          <p role="status" className="text-sm text-slate-600">
            {failed ? "Summary unavailable. Refresh to retry." : "Loading today’s totals…"}
          </p>
        ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-[#EFF6FF] p-3.5">
            <p className="text-xs font-medium text-[#2563EB]">Total Collected</p>
            <p className="mt-1 text-xl font-bold text-[#111827]">
              {formatINR(summary.totalCollections)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F6FA] p-3.5">
            <p className="text-xs text-[#64748B]">Online Sales</p>
            <p className="mt-1 text-lg font-bold text-[#111827]">
              {formatINR(summary.onlineSales)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F6FA] p-3.5">
            <p className="text-xs text-[#64748B]">Shop Sales</p>
            <p className="mt-1 text-lg font-bold text-[#111827]">
              {formatINR(summary.shopSales)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3.5">
            <p className="text-xs text-emerald-700">Repair Payments</p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              {formatINR(summary.repairCollections)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Cash Received</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary.cashReceived)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">UPI Received</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary.upiReceived)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Card at Store</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary.cardReceived)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Refunds Today</p>
            <p className="mt-0.5 text-base font-bold text-red-600">
              {formatINR(summary.refunds)}
            </p>
          </div>
        </div>

        )}
        {summary && (
          <div className="bb-bars">
            {([["Online", summary.onlineSales], ["In store", summary.shopSales], ["Repairs", summary.repairCollections]] as const).map(([label, amount]) => (
              <div key={label}>
                <span>{label}</span>
                <div aria-hidden="true"><i style={{ width: Math.max(0, amount) / Math.max(1, summary.onlineSales, summary.shopSales, summary.repairCollections) * 100 + "%" }} /></div>
                <strong>{formatINR(amount)}</strong>
              </div>
            ))}
          </div>
        )}
        {summary && summary.estimatedGrossProfit !== null && (
          <p className="text-xs text-[#64748B]">
            Estimated gross profit (items with buying price set):{" "}
            <strong className="text-emerald-700">
              {formatINR(summary.estimatedGrossProfit)}
            </strong>
          </p>
        )}
      </div>
      <h2 className="text-lg font-bold">Quick actions</h2>
      {/* 8 Big Touch-Friendly Action Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className={`flex min-h-24 flex-col justify-between rounded-2xl border p-4 transition active:scale-[0.98] ${
                card.primary
                  ? "border-[#2563EB] bg-[#2563EB] text-white shadow-sm"
                  : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#2563EB]/50"
              }`}
            >
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  card.primary ? "bg-white/20 text-white" : "bg-[#EFF6FF] text-[#2563EB]"
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="mt-3">
                <p className="text-base font-bold leading-tight">{card.label}</p>
                <p
                  className={`mt-0.5 text-xs ${
                    card.primary ? "text-white/85" : "text-[#64748B]"
                  }`}
                >
                  {card.sub}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
