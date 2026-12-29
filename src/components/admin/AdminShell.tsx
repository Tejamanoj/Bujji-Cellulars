"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  LayoutDashboard,
  LogOut,
  Package,
  ReceiptIndianRupee,
  Settings,
  ShoppingCart,
  Store,
  Users,
  Wrench,
} from "lucide-react";
import { clearAdminClientCache } from "@/components/admin/useAdminState";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";
import { AdminSessionGuard } from "@/components/admin/AdminSessionGuard";
import { clearAppBadgeSafely } from "@/lib/notifications/app-badge";

const ADMIN_NAV = [
  { label: "Home", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Quick Sale", href: "/admin/quick-sale", icon: ReceiptIndianRupee },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Stock", href: "/admin/inventory", icon: Boxes },
  { label: "Orders", href: "/admin/orders", icon: ShoppingCart },
  { label: "Repairs", href: "/admin/repairs", icon: Wrench },
  { label: "Customers", href: "/admin/customers", icon: Users },
  { label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { label: "Alerts", href: "/admin/notifications", icon: Bell },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    clearAdminClientCache();
    void clearAppBadgeSafely();
    let endpoint: string | undefined;
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        endpoint = sub?.endpoint;
      }
    } catch {
      // Ignore push lookup errors during logout
    }
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    });
    router.replace("/admin/login");
  };

  return (
    <div className="bc-staff min-h-screen bg-[#f4f8ff] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="bc-rail w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[#E5E7EB] bg-white flex flex-col">
        <div className="flex h-16 items-center justify-between gap-2.5 border-b border-[#E5E7EB] px-5">
          <div className="flex items-center gap-2.5">
            <div className="relative h-9 w-9 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
              <Image
                src="/images/bujji-logo.jpg"
                alt="Bujji Cellulars Logo"
                fill
                sizes="36px"
                className="object-contain p-0.5"
              />
            </div>
            <div className="leading-none">
              <p className="text-sm font-bold text-[#111827]">Bujji Admin</p>
              <p className="text-[11px] text-[#64748B]">Management Portal</p>
            </div>
          </div>
          <div className="lg:hidden">
            <AdminNotificationBell />
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto p-3 flex-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onPointerEnter={() => { if (!active) router.prefetch(item.href); }}
                onFocus={() => { if (!active) router.prefetch(item.href); }}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#EFF6FF] text-[#2563EB]"
                    : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#111827]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:block border-t border-[#E5E7EB] p-3 space-y-1">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#111827]"
          >
            <Store className="h-4 w-4" />
            View Storefront
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="hidden lg:flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white px-8">
          <span className="font-semibold text-[#091f5e]">Bujji Cellulars</span>
          <AdminNotificationBell />
        </div>
        <div className="bc-workspace flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</div>
      </div>
      <AdminSessionGuard />
    </div>
  );
}
