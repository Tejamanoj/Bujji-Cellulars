"use client";

import { useEffect, useState } from "react";

// Wake only when a deadline passes or the customer returns from a UPI app.
export function usePaymentClock(deadlines: string | number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!deadlines) return;
    const times = String(deadlines).split(",").map(Number);
    let timer: number | undefined;
    const tick = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = Math.min(...times.filter(t => t > current));
      if (Number.isFinite(next)) timer = window.setTimeout(tick, Math.min(2147483647, next - current + 1));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadlines]);
  return now;
}
