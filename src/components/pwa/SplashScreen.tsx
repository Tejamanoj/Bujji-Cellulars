"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";

declare global {
  interface Window {
    __bcSplashDone?: boolean;
  }
}

// Resets only on full page load / fresh tab / PWA launch.
// Marked true ONLY after the splash finishes so React StrictMode double-mount
// in local dev never suppresses the animation.
let hasFinishedSplashThisLoad = false;

export function SplashScreen() {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");

  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isAdminRoute || hasFinishedSplashThisLoad) {
      window.__bcSplashDone = true;
      window.dispatchEvent(new CustomEvent("bujji:splash-done"));
      return;
    }

    window.__bcSplashDone = false;

    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const totalMs = prefersReduced ? 450 : 2250;

    const startTimer = window.setTimeout(() => {
      setVisible(true);
    }, 0);

    // Failsafe timer guarantees splash always clears even if CSS/events fail
    const doneTimer = window.setTimeout(() => {
      hasFinishedSplashThisLoad = true;
      setVisible(false);
      window.__bcSplashDone = true;
      window.dispatchEvent(new CustomEvent("bujji:splash-done"));
    }, totalMs);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(doneTimer);
    };
  }, [isAdminRoute]);

  if (!visible || isAdminRoute) return null;

  return (
    <div
      role="status"
      aria-label="Loading Bujji Cellulars"
      className="bc-splash-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white pointer-events-none select-none"
    >
      <div className="relative flex flex-col items-center justify-center">
        {/* Subtle electric-blue ambient glow */}
        <div
          aria-hidden="true"
          className="bc-splash-glow absolute h-52 w-52 rounded-full bg-[#2563EB]/15 blur-3xl sm:h-72 sm:w-72"
        />

        {/* Original Bujji Cellulars Logo (140px mobile, 200px desktop) */}
        <div className="bc-splash-logo relative h-[140px] w-[140px] overflow-hidden rounded-3xl border border-[#E5E7EB]/80 bg-white p-3 shadow-xl shadow-[#2563EB]/10 sm:h-[200px] sm:w-[200px]">
          <Image
            src="/images/bujji-logo.jpg"
            alt="Bujji Cellulars"
            fill
            priority
            sizes="(max-width: 640px) 140px, 200px"
            className="object-contain p-2"
          />
        </div>

        {/* Clean brand name reveal */}
        <div className="bc-splash-text mt-5 text-center">
          <p className="text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
            Bujji <span className="text-[#2563EB]">Cellulars</span>
          </p>
        </div>
      </div>
    </div>
  );
}
