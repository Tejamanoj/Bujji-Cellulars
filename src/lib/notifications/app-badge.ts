"use client";

type BadgingNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function isAppBadgeSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as BadgingNavigator;
  return typeof nav.setAppBadge === "function";
}

export async function syncAppBadge(count: number): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as BadgingNavigator;
  const normalized = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  try {
    if (normalized > 0 && typeof nav.setAppBadge === "function") {
      await nav.setAppBadge(normalized);
      return true;
    }
    if (normalized === 0 && typeof nav.clearAppBadge === "function") {
      await nav.clearAppBadge();
      return true;
    }
  } catch {
    // Gracefully ignore unsupported/restricted environments
  }
  return false;
}

export async function clearAppBadgeSafely(): Promise<boolean> {
  return syncAppBadge(0);
}
