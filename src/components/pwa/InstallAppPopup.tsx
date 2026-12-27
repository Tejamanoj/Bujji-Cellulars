"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Share, X } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppPopup() {
  const pathname = usePathname();
  const { toastActive } = useCart();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [loginTipOpen, setLoginTipOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register service worker safely
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in unsupported/restricted environments
      });
    }

    // Never show when already installed in standalone mode
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in window.navigator &&
        Boolean((window.navigator as { standalone?: boolean }).standalone));
    if (isStandalone) return;

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua) && !("MSStream" in window);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    const handleViewportResize = () => {
      if (!window.visualViewport) return;
      setKeyboardOpen(window.innerHeight - window.visualViewport.height > 150);
    };

    const handleLoginTipState = (e: Event) => {
      const detail = (e as CustomEvent<{ visible?: boolean }>).detail;
      setLoginTipOpen(Boolean(detail?.visible));
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("bujji:login-tip-state", handleLoginTipState);
    window.visualViewport?.addEventListener("resize", handleViewportResize);

    // Wait until splash screen completes so popup never overlaps opening animation
    let showTimer: number | undefined;
    const scheduleShow = () => {
      if (showTimer !== undefined) return;
      showTimer = window.setTimeout(() => {
        if (iosDevice) {
          setIsIos(true);
        }
        setVisible(true);
      }, 600);
    };

    const splashDone = Boolean(
      (window as Window & { __bcSplashDone?: boolean }).__bcSplashDone
    );
    const onSplashDone = () => scheduleShow();

    if (splashDone || window.location.pathname.startsWith("/admin")) {
      scheduleShow();
    } else {
      window.addEventListener("bujji:splash-done", onSplashDone, { once: true });
      // Safety fallback in case splash never dispatches
      window.setTimeout(scheduleShow, 3000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("bujji:splash-done", onSplashDone);
      window.removeEventListener("bujji:login-tip-state", handleLoginTipState);
      window.visualViewport?.removeEventListener("resize", handleViewportResize);
      if (showTimer !== undefined) window.clearTimeout(showTimer);
    };
  }, []);

  const hidePopup =
    !visible ||
    toastActive ||
    keyboardOpen ||
    loginTipOpen ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/checkout") ||
    pathname === "/offline";

  const handleDismiss = () => {
    setVisible(false);
    setShowIosGuide(false);
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setVisible(false);
          setDeferredPrompt(null);
        } else {
          handleDismiss();
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    // Fallback instructions when native prompt event is unavailable (e.g. iOS Safari)
    setShowIosGuide(true);
  };

  return (
    <AnimatePresence>
      {!hidePopup && (
        <motion.aside
          data-install-prompt=""
          role="dialog"
          aria-label="Install Bujji Cellulars"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xl shadow-[#111827]/10 sm:left-auto sm:right-6 sm:w-[320px] lg:bottom-4"
        >
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            className="absolute right-3 top-3 rounded-lg p-1 text-[#64748B] transition-colors hover:bg-[#F4F6FA] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3 pr-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="Bujji Cellulars"
              className="h-11 w-11 shrink-0 rounded-xl border border-[#E5E7EB]"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111827]">
                Install Bujji Cellulars
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                Add Bujji Cellulars to your home screen and open it in one tap,
                like an app.
              </p>
            </div>
          </div>

          {showIosGuide ? (
            <div className="mt-3 rounded-xl bg-[#F4F6FA] p-3 text-xs text-[#111827] space-y-1">
              <p className="font-semibold flex items-center gap-1.5 text-[#2563EB]">
                <Share className="h-3.5 w-3.5" />
                {isIos ? "Install on iPhone / iPad" : "Install from Browser"}
              </p>
              <p className="text-[#64748B]">
                1. Open your browser menu or <strong>Share</strong> icon.
                <br />
                2. Tap <strong>Add to Home Screen</strong>.
                <br />
                3. Confirm to launch like an app.
              </p>
            </div>
          ) : (
            <button
              type="button"
              disabled={installing}
              onClick={handleInstallClick}
              className="mt-3.5 flex h-10 w-full items-center justify-center rounded-xl bg-[#2563EB] text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
            >
              {installing ? "Opening installer..." : "Install app"}
            </button>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
