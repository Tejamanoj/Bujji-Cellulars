export type AdminNotificationCategory =
  | "ORDER"
  | "COD_ORDER"
  | "REPAIR"
  | "PAYMENT_PROOF"
  | "PAYMENT_RESUBMIT"
  | "CANCELLATION"
  | "INVESTIGATION"
  | "REFUND"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "SECURITY"
  | "BACKUP"
  | "STORAGE";

export interface AdminNotificationPreferences {
  enabled: boolean;
  newOrders: boolean;
  codOrders: boolean;
  repairBookings: boolean;
  paymentVerification: boolean;
  orderCancellations: boolean;
  refundRequests: boolean;
  inventoryAlerts: boolean;
  securityAlerts: boolean;
  soundEnabled: boolean;
  pushEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: AdminNotificationPreferences = {
  enabled: true,
  newOrders: true,
  codOrders: true,
  repairBookings: true,
  paymentVerification: true,
  orderCancellations: true,
  refundRequests: true,
  inventoryAlerts: true,
  securityAlerts: true,
  soundEnabled: true,
  pushEnabled: true,
};

export const ALLOWED_SESSION_TIMEOUT_MINUTES = [5, 15, 30, 60, 120, 240] as const;
export const DEFAULT_SESSION_TIMEOUT_MINUTES = 30;
export const ABSOLUTE_ADMIN_SESSION_HOURS = 8;

export function normalizePreferences(
  raw: unknown
): AdminNotificationPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  const obj = raw as Partial<AdminNotificationPreferences>;
  return {
    enabled: obj.enabled ?? true,
    newOrders: obj.newOrders ?? true,
    codOrders: obj.codOrders ?? true,
    repairBookings: obj.repairBookings ?? true,
    paymentVerification: obj.paymentVerification ?? true,
    orderCancellations: obj.orderCancellations ?? true,
    refundRequests: obj.refundRequests ?? true,
    inventoryAlerts: obj.inventoryAlerts ?? true,
    securityAlerts: obj.securityAlerts ?? true,
    soundEnabled: obj.soundEnabled ?? true,
    pushEnabled: obj.pushEnabled ?? true,
  };
}

export function isCategoryEnabled(
  prefs: AdminNotificationPreferences,
  category: AdminNotificationCategory
): boolean {
  if (!prefs.enabled) return false;
  switch (category) {
    case "ORDER":
      return prefs.newOrders;
    case "COD_ORDER":
      return prefs.codOrders;
    case "REPAIR":
      return prefs.repairBookings;
    case "PAYMENT_PROOF":
    case "PAYMENT_RESUBMIT":
    case "INVESTIGATION":
      return prefs.paymentVerification;
    case "CANCELLATION":
      return prefs.orderCancellations;
    case "REFUND":
      return prefs.refundRequests;
    case "LOW_STOCK":
    case "OUT_OF_STOCK":
      return prefs.inventoryAlerts;
    case "SECURITY":
    case "BACKUP":
    case "STORAGE":
      return prefs.securityAlerts;
    default:
      return true;
  }
}

const ALLOWED_PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  ".push.apple.com",
  ".notify.windows.com",
];

/**
 * Validates that a Web Push subscription endpoint is HTTPS and targets a
 * recognized browser push service host (prevents SSRF via arbitrary endpoints).
 */
export function isValidPushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || /^(\d+\.){3}\d+$/.test(host)) {
      return false;
    }
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith(".") ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

export function formatIstDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso)) + " IST";
  } catch {
    return iso;
  }
}
