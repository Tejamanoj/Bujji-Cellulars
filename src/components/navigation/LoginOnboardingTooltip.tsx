"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

const KEY_SEEN = "bc_onboarding_seen";
const KEY_DISMISSED = "bc_login_tip_dismissed";
const KEY_EXISTING = "bc_existing_customer";

declare global {
  interface Window {
    __bcSplashDone?: boolean;
    __bcLoginTipVisible?: boolean;
  }
}

interface LoginOnboardingTooltipProps {
  authChecked: boolean;
  isAuthenticated: boolean;
}

function broadcastVisibility(visible: boolean) {
  window.__bcLoginTipVisible = visible;
  window.dispatchEvent(
    new CustomEvent("bujji:login-tip-state", { detail: { visible } })
  );
}

export function LoginOnboardingTooltip({
  authChecked,
  isAuthenticated,
}: LoginOnboardingTooltipProps) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  const isExcludedRoute =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/reset-password");

  useEffect(() => {
    if (!authChecked || isAuthenticated || isExcludedRoute) {
      broadcastVisibility(false);
      return;
    }

    try {
      if (
        window.localStorage.getItem(KEY_EXISTING) === "1" ||
        window.localStorage.getItem(KEY_DISMISSED) === "1" ||
        window.localStorage.getItem(KEY_SEEN) === "1"
      ) {
        return;
      }
    } catch {
      return;
    }

    let showTimer: number | undefined;
    const scheduleShow = () => {
      if (showTimer !== undefined) return;
      showTimer = window.setTimeout(() => {
        try {
          if (
            window.localStorage.getItem(KEY_EXISTING) === "1" ||
            window.localStorage.getItem(KEY_DISMISSED) === "1" ||
            window.localStorage.getItem(KEY_SEEN) === "1"
          ) {
            return;
          }
          window.localStorage.setItem(KEY_SEEN, "1");
        } catch {
          // Ignore storage restrictions
        }
        setVisible(true);
        broadcastVisibility(true);
      }, 1200);
    };

    if (window.__bcSplashDone) {
      scheduleShow();
    } else {
      window.addEventListener("bujji:splash-done", scheduleShow, { once: true });
      const fallback = window.setTimeout(scheduleShow, 3000);
      return () => {
        window.removeEventListener("bujji:splash-done", scheduleShow);
        window.clearTimeout(fallback);
        if (showTimer !== undefined) window.clearTimeout(showTimer);
      };
    }

    return () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
    };
  }, [authChecked, isAuthenticated, isExcludedRoute]);

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(KEY_DISMISSED, "1");
      window.localStorage.setItem(KEY_SEEN, "1");
    } catch {
      // Ignore storage errors
    }
    setVisible(false);
    broadcastVisibility(false);
  };

  return (
    <AnimatePresence>
      {visible && !isAuthenticated && !isExcludedRoute && (
        <motion.aside
          role="dialog"
          aria-label="Welcome to Bujji Cellulars"
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="fixed right-3 top-[4.5rem] z-50 w-[min(19.5rem,calc(100vw-1.5rem))] rounded-2xl border border-[#2563EB]/25 bg-white p-4 shadow-xl shadow-[#111827]/12 sm:absolute sm:right-0 sm:top-[calc(100%+0.75rem)] sm:w-72"
        >
          {/* Arrow pointing up toward Login/Profile icon */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -top-2 right-5 h-3.5 w-3.5 rotate-45 border-l border-t border-[#2563EB]/25 bg-white"
          />

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss welcome tip"
            className="absolute right-2.5 top-2.5 rounded-lg p-1 text-[#64748B] transition-colors hover:bg-[#F4F6FA] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="pr-5">
            <p className="text-sm font-bold text-[#111827]">
              Welcome to Bujji <span className="text-[#2563EB]">Cellulars</span>!
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
              Sign in or create an account here to add products to your cart,
              place orders and track your purchases.
            </p>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Link
              href="/account"
              onClick={handleDismiss}
              className="inline-flex h-9 flex-1 items-center justify-center rounded-xl bg-[#2563EB] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[#E5E7EB] px-3 text-xs font-medium text-[#64748B] transition-colors hover:bg-[#F4F6FA] hover:text-[#111827] cursor-pointer"
            >
              Maybe later
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
