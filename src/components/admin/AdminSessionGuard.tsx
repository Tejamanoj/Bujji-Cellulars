"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Clock, LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { clearAdminClientCache } from "@/components/admin/useAdminState";
import { clearAppBadgeSafely } from "@/lib/notifications/app-badge";

const WARNING_SECONDS = 60;
const HEARTBEAT_MIN_GAP_MS = 60_000;
const ACTIVITY_BROADCAST_GAP_MS = 10_000;
const CHANNEL_NAME = "bujji-admin-session";

export function AdminSessionGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const [timeoutMinutes, setTimeoutMinutes] = useState(() => {
    if (typeof window === "undefined") return 30;
    try {
      const raw = window.sessionStorage.getItem("bujji_admin_timeout_cache");
      if (raw) {
        const parsed = JSON.parse(raw) as { minutes?: number; ts?: number };
        if (typeof parsed.minutes === "number" && typeof parsed.ts === "number" && Date.now() - parsed.ts < 60_000) {
          return parsed.minutes;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return 30;
  });
  const [warningSecondsLeft, setWarningSecondsLeft] = useState<number | null>(
    null
  );

  const lastActivityRef = useRef<number>(0);
  const lastBroadcastRef = useRef<number>(0);
  const lastHeartbeatRef = useRef<number>(0);
  const warningActiveRef = useRef<boolean>(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const performLogout = useCallback(
    async (reason: "timeout" | "manual", broadcast = true) => {
      clearAdminClientCache();
      if (reason === "manual") {
        void clearAppBadgeSafely();
      }
      if (broadcast) {
        try {
          channelRef.current?.postMessage({ type: "logout", reason });
          window.localStorage.setItem(
            "bujji_admin_logout_evt",
            `${reason}:${Date.now()}`
          );
        } catch {
          // Ignore storage/channel errors
        }
      }
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      router.replace(
        reason === "timeout" ? "/admin/login?reason=timeout" : "/admin/login"
      );
    },
    [router]
  );

  const sendHeartbeat = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastHeartbeatRef.current < HEARTBEAT_MIN_GAP_MS) {
      return;
    }
    lastHeartbeatRef.current = now;
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "HEARTBEAT" }),
      });
      if (res.status === 401 || res.status === 403) {
        void performLogout("timeout", true);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [performLogout]);

  const recordGenuineActivity = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    if (warningActiveRef.current) {
      warningActiveRef.current = false;
      setWarningSecondsLeft(null);
    }
    if (now - lastBroadcastRef.current >= ACTIVITY_BROADCAST_GAP_MS) {
      lastBroadcastRef.current = now;
      try {
        channelRef.current?.postMessage({ type: "activity", ts: now });
      } catch {
        // Ignore channel error
      }
    }
    void sendHeartbeat(false);
  }, [sendHeartbeat]);

  useEffect(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    lastHeartbeatRef.current = now;

    try {
      const raw = window.sessionStorage.getItem("bujji_admin_timeout_cache");
      if (raw) {
        const parsed = JSON.parse(raw) as { minutes?: number; ts?: number };
        if (typeof parsed.minutes === "number" && typeof parsed.ts === "number" && now - parsed.ts < 60_000) {
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Fetch configured timeout from server
    fetch("/api/admin/session", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok) {
          const data = (await res.json()) as { timeoutMinutes?: number };
          if (typeof data.timeoutMinutes === "number") {
            setTimeoutMinutes(data.timeoutMinutes);
            try {
              window.sessionStorage.setItem(
                "bujji_admin_timeout_cache",
                JSON.stringify({ minutes: data.timeoutMinutes, ts: Date.now() })
              );
            } catch {
              // Ignore storage errors
            }
          }
        }
      })
      .catch(() => {});
  }, []);

  // Route navigation counts as genuine admin activity
  useEffect(() => {
    const t = window.setTimeout(() => {
      recordGenuineActivity();
    }, 0);
    return () => window.clearTimeout(t);
  }, [pathname, recordGenuineActivity]);

  // Cross-tab sync + genuine DOM event listeners
  useEffect(() => {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (e) => {
        if (e.data?.type === "activity" && typeof e.data.ts === "number") {
          lastActivityRef.current = Math.max(lastActivityRef.current, e.data.ts);
          if (warningActiveRef.current) {
            warningActiveRef.current = false;
            setWarningSecondsLeft(null);
          }
        } else if (e.data?.type === "logout") {
          clearAdminClientCache();
          router.replace("/admin/login?reason=timeout");
        }
      };
      channelRef.current = ch;
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === "bujji_admin_logout_evt" && e.newValue) {
        clearAdminClientCache();
        router.replace("/admin/login?reason=timeout");
      }
    };

    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((evt) =>
      window.addEventListener(evt, recordGenuineActivity, { passive: true })
    );
    window.addEventListener("storage", onStorage);

    const ticker = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      const limitMs = timeoutMinutes * 60_000;
      const remainingSec = Math.ceil((limitMs - idleMs) / 1000);
      if (remainingSec <= 0) {
        warningActiveRef.current = false;
        setWarningSecondsLeft(null);
        void performLogout("timeout", true);
      } else if (remainingSec <= WARNING_SECONDS) {
        warningActiveRef.current = true;
        setWarningSecondsLeft(remainingSec);
      } else if (warningActiveRef.current) {
        warningActiveRef.current = false;
        setWarningSecondsLeft(null);
      }
    }, 1000);

    return () => {
      events.forEach((evt) =>
        window.removeEventListener(evt, recordGenuineActivity)
      );
      window.removeEventListener("storage", onStorage);
      window.clearInterval(ticker);
      channelRef.current?.close();
    };
  }, [performLogout, recordGenuineActivity, router, timeoutMinutes]);

  if (warningSecondsLeft === null) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Session expiry warning"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Clock className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-[#111827]">
          Session About to Expire
        </h2>
        <p className="text-sm text-[#64748B]">
          Your session is about to expire due to inactivity. You will be
          automatically logged out in{" "}
          <strong className="font-mono text-[#111827]">
            {warningSecondsLeft}
          </strong>{" "}
          seconds.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button
            type="button"
            onClick={() => {
              lastActivityRef.current = Date.now();
              setWarningSecondsLeft(null);
              void sendHeartbeat(true);
            }}
          >
            Stay Logged In
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void performLogout("manual", true)}
          >
            <LogOut className="h-4 w-4" />
            Logout Now
          </Button>
        </div>
      </div>
    </div>
  );
}
