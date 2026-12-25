"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  IndianRupee,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wrench,
} from "lucide-react";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Badge } from "@/components/ui/Badge";

const QUICK_ACTIONS = [
  { label: "Add Product", desc: "Smart auto-fill", href: "/admin/products", icon: Plus, accent: true },
  { label: "Update Stock", desc: "Quick adjust", href: "/admin/inventory", icon: Boxes, accent: false },
  { label: "Manage Orders", desc: "Dispatch & pickup", href: "/admin/orders", icon: ShoppingCart, accent: false },
  { label: "Verify Payments", desc: "Approve UPI UTR", href: "/admin/orders", icon: ShieldCheck, accent: false },
  { label: "Repair Booking", desc: "Status & quotes", href: "/admin/repairs", icon: Wrench, accent: false },
];

export default function AdminDashboardPage() {
  const { data, loading, error } = useAdminState();

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-xl bg-white" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Unable to load dashboard."}
      </div>
    );
  }

  const pendingPayments = data.orders.filter(
    (o) => o.payment?.status === "PENDING_VERIFICATION"
  ).length;

  const statCards = [
    { label: "Total Sales", value: formatINR(data.kpis.totalSales), icon: IndianRupee, href: "/admin/orders" },
    { label: "Pending Orders", value: data.kpis.pendingOrders, icon: ShoppingCart, href: "/admin/orders" },
    { label: "UPI Pending", value: pendingPayments, icon: CheckCircle2, href: "/admin/orders" },
    { label: "Low Stock", value: data.kpis.lowStockProducts, icon: AlertTriangle, href: "/admin/inventory" },
    { label: "Active Repairs", value: data.kpis.pendingRepairs, icon: Wrench, href: "/admin/repairs" },
    { label: "Customers", value: data.kpis.totalCustomers, icon: Users, href: "/admin/customers" },
  ];

  return (
    <div className="space-y-7">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          Quick Control Center
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
          Store Dashboard
        </h1>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              href={action.href}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition-all hover:-translate-y-0.5 ${
                action.accent
                  ? "border-[#2563EB] bg-[#2563EB] text-white shadow-sm shadow-[#2563EB]/20 hover:bg-[#1D4ED8]"
                  : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#2563EB]/40"
              }`}
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  action.accent ? "bg-white/20 text-white" : "bg-[#EFF6FF] text-[#2563EB]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="mt-3">
                <p className="text-sm font-semibold leading-tight">{action.label}</p>
                <p
                  className={`mt-0.5 text-[11px] ${
                    action.accent ? "text-white/80" : "text-[#64748B]"
                  }`}
                >
                  {action.desc}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Minimal KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:border-[#2563EB]/40"
            >
              <div className="flex items-center justify-between text-[#64748B]">
                <span className="text-xs font-medium">{card.label}</span>
                <Icon className="h-3.5 w-3.5 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-xl font-bold text-[#111827]">{card.value}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Orders Needing Action */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111827]">
              Recent Orders &amp; UPI Queue
            </h2>
            <Link
              href="/admin/orders"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="mt-4 divide-y divide-[#E5E7EB]">
            {data.orders.slice(0, 5).map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#111827]">
                    {order.orderNumber} &middot; {order.customerName}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    UTR: {order.payment?.upiReference || "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-[#111827]">
                    {formatINR(order.totalAmount)}
                  </p>
                  <Badge
                    variant={
                      order.payment?.status === "VERIFIED" ? "success" : "blue"
                    }
                  >
                    {order.payment?.status === "PENDING_VERIFICATION"
                      ? "Verify UPI"
                      : order.status.replace(/_/g, " ")}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Low Stock Alert List */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111827]">
              Low Stock Alerts
            </h2>
            <Link
              href="/admin/inventory"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Restock
            </Link>
          </div>
          <div className="mt-4 divide-y divide-[#E5E7EB]">
            {data.products
              .filter((p) => p.stockQuantity <= p.lowStockThreshold)
              .slice(0, 5)
              .map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#111827]">{prod.name}</p>
                    <p className="text-xs text-[#64748B]">{prod.brand}</p>
                  </div>
                  <Badge variant={prod.stockQuantity === 0 ? "neutral" : "blue"}>
                    {prod.stockQuantity === 0
                      ? "Out of Stock"
                      : `${prod.stockQuantity} left`}
                  </Badge>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
