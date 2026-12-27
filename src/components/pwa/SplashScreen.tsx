"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";

declare global {
  interface Window {
    __bcSplashDone?: boolean;
  }
}

// The store layout persists across client navigations. Render the cover in
// the initial HTML, so even slow hydration cannot expose the page first.
export function SplashScreen() {
  const overlay = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useLayoutEffect(() => {
    const node = overlay.current;
    if (!node) return;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setVisible(false);
      window.__bcSplashDone = true;
      window.dispatchEvent(new CustomEvent("bujji:splash-done"));
    };
    const onEnd = (event: AnimationEvent) => {
      if (event.target === node) finish();
    };
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const internal = nav?.type === "navigate" && document.referrer.startsWith(location.origin + "/");
    if (window.__bcSplashDone || internal) {
      node.style.display = "none";
      queueMicrotask(finish);
      return () => { finished = true; };
    }
    node.addEventListener("animationend", onEnd);
    // CSS may already have finished before React attached its listeners.
    const timer = window.setTimeout(finish,
      getComputedStyle(node).visibility === "hidden" ? 0 : 1050);
    return () => {
      node.removeEventListener("animationend", onEnd);
      window.clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      ref={overlay}
      role="status"
      aria-label="Loading Bujji Cellulars"
      className="bc-splash-overlay fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white select-none"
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
            preload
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
