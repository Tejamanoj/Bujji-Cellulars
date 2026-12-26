const PENDING_ACTION_KEY = "bc_pending_cart_action_v1";

/**
 * Validates that a redirect destination is strictly a safe internal relative path.
 * Blocks protocol-relative URLs (//evil.com), external schemes, backslashes, and control chars.
 */
export function getSafeInternalRedirect(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t\\]/.test(trimmed)) return fallback;
  if (trimmed.includes("://")) return fallback;
  return trimmed;
}

export interface PendingCartAction {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  slug: string;
  name: string;
  image: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
  redirectCheckout?: boolean;
  savedAt: number;
}

export function savePendingCartAction(action: Omit<PendingCartAction, "savedAt">) {
  try {
    const payload: PendingCartAction = { ...action, savedAt: Date.now() };
    window.sessionStorage.setItem(PENDING_ACTION_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingCartAction(): PendingCartAction | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_ACTION_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_ACTION_KEY);
    const parsed = JSON.parse(raw) as PendingCartAction;
    if (!parsed || typeof parsed.productId !== "string" || typeof parsed.slug !== "string") {
      return null;
    }
    // Expire stale pending actions after 15 minutes
    if (Date.now() - (parsed.savedAt || 0) > 15 * 60_000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
