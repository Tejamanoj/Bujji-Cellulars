"use client";

import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Store, User, Wrench } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";

function TapFeedback() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span role="status" aria-label="Opening page" className="absolute inset-x-3 bottom-0 h-0.5 rounded bg-blue-600 motion-safe:animate-pulse" />
  ) : null;
}

const ITEMS = [
  { label: "Home", href: "/", icon: Home },
  { label: "Shop", href: "/shop", icon: Store },
  { label: "Repairs", href: "/repairs", icon: Wrench },
  { label: "Cart", href: "/cart", icon: ShoppingBag, badge: true },
  { label: "Account", href: "/account", icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { totalItems, mounted } = useCart();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      setKeyboardOpen(window.innerHeight - vv.height > 150);
    };
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  if (keyboardOpen) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E7EB] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative touch-manipulation active:bg-blue-100 flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors sm:text-[11px] ${
                active ? "bg-blue-50 text-[#133ece] font-bold" : "text-[#30466b]"
              }`}
            >
              <div className="relative">
                <Icon className="h-[21px] w-[21px] sm:h-5 sm:w-5" />
                {item.badge && mounted && totalItems > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[9px] font-bold text-white">
                    {totalItems}
                  </span>
                )}
              </div>
              <span className="leading-none">{item.label}</span>
              <TapFeedback />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
