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
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";

interface DailySummary {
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

export default function AdminDashboardPage() {
  const { data, loading, error } = useAdminState();
  const [summary, setSummary] = useState<DailySummary | null>(null);

  useEffect(() => {
    fetch("/api/admin/summary", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: DailySummary | null) => {
        if (body) setSummary(body);
      })
      .catch(() => {});
  }, []);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-white" />
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Unable to load shop dashboard."}
      </div>
    );
  }

  const pendingPayments =
    summary?.pendingPaymentsCount ??
    data.orders.filter((o) => o.payment?.status === "PENDING_VERIFICATION").length;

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
      href: "/admin/products",
      icon: Plus,
      primary: false,
    },
    {
      label: "Update Stock",
      sub: `${data.kpis.lowStockProducts} low stock`,
      href: "/admin/inventory",
      icon: Boxes,
      primary: false,
    },
    {
      label: "New Orders",
      sub: `${data.kpis.pendingOrders} pending`,
      href: "/admin/orders",
      icon: ShoppingCart,
      primary: false,
    },
    {
      label: "Check Payment",
      sub: `${pendingPayments} to check`,
      href: "/admin/orders",
      icon: ShieldCheck,
      primary: false,
    },
    {
      label: "Add Repair",
      sub: `${data.kpis.pendingRepairs} active repairs`,
      href: "/admin/repairs",
      icon: Wrench,
      primary: false,
    },
    {
      label: "Customers",
      sub: `${data.kpis.totalCustomers} saved`,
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#111827] sm:text-3xl">
          Shop Home
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Tap any button below to manage your daily shop work.
        </p>
      </div>

      {/* 8 Big Touch-Friendly Action Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className={`flex min-h-28 flex-col justify-between rounded-2xl border p-4 transition active:scale-[0.98] ${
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

      {/* Today's Shop Summary */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#111827]">Today&apos;s Sales Summary</h2>
          <Link href="/admin/reports" className="text-xs font-semibold text-[#2563EB] hover:underline">
            Full Report →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-[#EFF6FF] p-3.5">
            <p className="text-xs font-medium text-[#2563EB]">Total Collected</p>
            <p className="mt-1 text-xl font-bold text-[#111827]">
              {formatINR(summary?.totalCollections ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F6FA] p-3.5">
            <p className="text-xs text-[#64748B]">Online Sales</p>
            <p className="mt-1 text-lg font-bold text-[#111827]">
              {formatINR(summary?.onlineSales ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F6FA] p-3.5">
            <p className="text-xs text-[#64748B]">Shop Sales</p>
            <p className="mt-1 text-lg font-bold text-[#111827]">
              {formatINR(summary?.shopSales ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3.5">
            <p className="text-xs text-emerald-700">Repair Payments</p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              {formatINR(summary?.repairCollections ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Cash Received</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary?.cashReceived ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">UPI Received</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary?.upiReceived ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Card at Store</p>
            <p className="mt-0.5 text-base font-bold text-[#111827]">
              {formatINR(summary?.cardReceived ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] p-3">
            <p className="text-xs text-[#64748B]">Refunds Today</p>
            <p className="mt-0.5 text-base font-bold text-red-600">
              {formatINR(summary?.refunds ?? 0)}
            </p>
          </div>
        </div>

        {summary && summary.estimatedGrossProfit !== null && (
          <p className="text-xs text-[#64748B]">
            Estimated gross profit (items with buying price set):{" "}
            <strong className="text-emerald-700">
              {formatINR(summary.estimatedGrossProfit)}
            </strong>
          </p>
        )}
      </div>
    </div>
  );
}
