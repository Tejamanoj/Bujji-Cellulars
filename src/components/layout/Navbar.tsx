"use client";

import { Suspense, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Menu, Search, ShieldCheck, ShoppingBag, User } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { LoginOnboardingTooltip } from "@/components/navigation/LoginOnboardingTooltip";

const SearchModal = dynamic(
  () => import("@/components/navigation/SearchModal").then((m) => m.SearchModal),
  { ssr: false }
);

const MobileMenu = dynamic(
  () => import("@/components/navigation/MobileMenu").then((m) => m.MobileMenu),
  { ssr: false }
);

const NAV_LINKS = [
  { label: "Smartphones", href: "/shop?category=smartphones" },
  { label: "Accessories", href: "/shop?category=mobile-accessories" },
  { label: "Appliances", href: "/shop?category=televisions" },
  { label: "Power & Inverters", href: "/shop?category=inverters" },
  { label: "Repairs", href: "/repairs" },
];

const CustomerAlerts = dynamic(() => import("@/components/customer/CustomerAlerts"), { ssr: false });

export function Navbar() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { totalItems, mounted, isAuthenticated, authChecked } = useCart();

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-[#E5E7EB] bg-white/95 sm:bg-white/90 sm:backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          {/* Brand Logo */}
          <Link
            href="/"
            className="flex min-w-0 shrink-0 items-center gap-2 text-[#111827] transition-opacity hover:opacity-90 sm:gap-2.5"
          >
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-xs sm:h-10 sm:w-10">
              <Image
                src="/images/bujji-logo.jpg"
                alt="Bujji Cellulars Logo"
                fill
                sizes="40px"
                className="object-contain p-0.5"
                loading="eager"
              />
            </div>
            <div className={isAuthenticated ? "hidden min-[440px]:flex flex-col leading-none" : "flex flex-col leading-none"}>
              <span className="whitespace-nowrap text-sm font-bold tracking-tight sm:text-base">
                Bujji <span className="text-[#2563EB]">Cellulars</span>
              </span>
              <span className="hidden whitespace-nowrap text-[10px] font-medium uppercase tracking-widest text-[#64748B] sm:block">
                Mobiles &amp; Electronics
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#64748B] transition-colors hover:bg-[#F4F6FA] hover:text-[#111827]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isAuthenticated && <CustomerAlerts />}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search products"
              className="flex h-9 w-9 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] text-sm text-[#64748B] transition-colors hover:border-[#2563EB]/40 hover:text-[#111827] sm:h-10 sm:w-auto sm:px-3"
            >
              <Search className="h-4 w-4" />
              <span className="hidden md:inline">Search...</span>
            </button>

            <div className="relative">
              <Link
                href="/account"
                aria-label={isAuthenticated ? "Customer account" : "Login or register"}
                className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-[#111827] transition-colors hover:border-[#2563EB]/40 hover:text-[#2563EB] sm:h-10 sm:px-3"
              >
                <User className="h-4 w-4 shrink-0" />
                {authChecked && !isAuthenticated && (
                  <span className="hidden text-xs font-semibold sm:inline">
                    Login
                  </span>
                )}
              </Link>
              <Suspense fallback={null}>
                <LoginOnboardingTooltip
                  authChecked={authChecked}
                  isAuthenticated={isAuthenticated}
                />
              </Suspense>
            </div>

            <Link
              href="/admin/login"
              prefetch={false}
              aria-label="Admin portal"
              title="Admin Portal"
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] sm:flex"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>

            <Link
              href="/cart"
              aria-label="Shopping cart"
              className="relative flex h-9 items-center gap-1.5 rounded-xl bg-[#111827] px-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2563EB] sm:h-10 sm:gap-2 sm:px-3.5"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[11px] font-semibold text-white">
                {mounted ? totalItems : 0}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#111827] sm:h-10 sm:w-10 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {searchOpen && (
        <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      )}
      {mobileOpen && (
        <MobileMenu
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          navLinks={NAV_LINKS}
        />
      )}
    </>
  );
}
