"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { checkLines, retry } from "./availability";
import { demoProducts } from "@/lib/data/demo-products";
import { CheckCircle2 } from "lucide-react";

export interface CartLineItem {
  key: string;
  productId?: string;
  variantId?: string;
  customizationId?: string;
  slug?: string;
  name: string;
  variantLabel?: string;
  image: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}

interface CartContextValue {
  items: CartLineItem[];
  totalItems: number;
  subtotal: number;
  couponCode: string;
  couponDiscount: number;
  couponPending: boolean;
  checkoutKey: string;
  mounted: boolean;
  toastActive: boolean;
  isAuthenticated: boolean;
  authChecked: boolean;
  setIsAuthenticated: (val: boolean) => void;
  showNotice: (msg: string) => void;
  addItem: (item: Omit<CartLineItem, "key"> & { key?: string }) => Promise<string>;
  removeItem: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  applyCouponState: (code: string, discount: number, subtotal?: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
function newCartKey() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (b, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0")).join("");
}
const STORAGE_KEY = "bujji_cellulars_cart_v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const current = useRef<CartLineItem[]>([]);
  const checking = useRef(false);
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [checkoutKey, setCheckoutKey] = useState("");
  const [quote, setQuote] = useState<{ code: string; subtotal: number; discount: number }>();
  const [mounted, setMounted] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me?view=session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { id?: string } | null } | null) => {
        if (!active) return;
        const loggedIn = Boolean(data?.user?.id);
        setIsAuthenticated(loggedIn);
        if (loggedIn) {
          try {
            window.localStorage.setItem("bc_existing_customer", "1");
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setCheckoutKey(newCartKey());
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            items?: CartLineItem[];
            couponCode?: string;
            checkoutKey?: string;
          };
          if (Array.isArray(parsed.items)) {
            const items = parsed.items.filter(item => !demoProducts.some(p => p.slug === item.slug && p.name === item.name));
            current.current = items;
            setItems(items);
            if (items.length !== parsed.items.length) { parsed.couponCode = ""; parsed.checkoutKey = undefined; }
          }
          if (typeof parsed.couponCode === "string")
            setCouponCode(parsed.couponCode);
          if (typeof parsed.checkoutKey === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(parsed.checkoutKey))
            setCheckoutKey(parsed.checkoutKey);
        }
      } catch {
        // Ignore invalid localStorage
      }
      setMounted(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ items, couponCode, checkoutKey })
      );
    } catch {
      // Ignore quota errors
    }
  }, [items, couponCode, checkoutKey, mounted]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const addItem = useCallback(
    async (incoming: Omit<CartLineItem, "key"> & { key?: string }) => {
      const key =
        incoming.key ||
        (incoming.customizationId
          ? `custom:${incoming.customizationId}`
          : `${incoming.productId || "item"}:${incoming.variantId || "default"}`);

      if (checking.current) return "Please wait for the stock check.";
      checking.current = true;
      const before = current.current;
      try {
        const existing = before.find(item => item.key === key);
        const line = { ...incoming, key, quantity: (existing?.quantity ?? 0) + incoming.quantity };
        const others = before.filter(item => item.key !== key);
        const [check] = await checkLines([line, ...others.filter(item => item.productId === line.productId)]);
        if (current.current !== before) return "Cart changed. Please try again.";
        if (check.error) { showToast(check.error); return check.error; }
        line.maxStock = check.limit;
        current.current = existing ? before.map(item => item.key === key ? line : item) : [...before, line];
        setCheckoutKey(newCartKey());
        setItems(current.current);
        showToast(`Added "${incoming.name}" to cart`);
        return "";
      } catch {
        showToast(retry);
        return retry;
      } finally { checking.current = false; }
    },
    [showToast]
  );

  const removeItem = useCallback((key: string) => {
    current.current = current.current.filter(item => item.key !== key);
    setCheckoutKey(newCartKey());
    setItems(current.current);
  }, []);

  const updateQuantity = useCallback(async (key: string, quantity: number) => {
    if (quantity <= 0) return removeItem(key);
    const before = current.current;
    const line = before.find(i => i.key === key);
    if (!line || !Number.isInteger(quantity)) return;
    const next = { ...line, quantity };
    if (quantity > line.quantity) {
      try {
        const [check] = await checkLines([next, ...before.filter(i => i.key !== key && i.productId === line.productId)]);
        if (current.current !== before) return;
        if (check.error) { showToast(check.error); setItems([...before]); return; }
        next.maxStock = check.limit;
      } catch { showToast(retry); return; }
    }
    current.current = before.map(i => i.key === key ? next : i);
    setCheckoutKey(newCartKey());
    setItems(current.current);
  }, [removeItem, showToast]);

  const applyCouponState = useCallback((code: string, discount: number, subtotal = 0) => {
    setCouponCode(code);
    setQuote({ code, subtotal, discount });
  }, []);

  const clearCart = useCallback(() => {
    current.current = [];
    setCheckoutKey(newCartKey());
    setItems(current.current);
    setCouponCode("");
    setQuote(undefined);
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items]
  );

  const couponPending = !!couponCode && (quote?.code !== couponCode || quote.subtotal !== subtotal);
  const couponDiscount = couponCode && !couponPending ? quote?.discount ?? 0 : 0;
  useEffect(() => {
    if (!couponPending) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/coupons/validate", {
      method: "POST", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: couponCode, subtotal }),
    }).then(async response => {
      const result = await response.json();
      if (signal.aborted) return;
      if (!response.ok || !Number.isFinite(result.discount)) throw new Error();
      setQuote({ code: couponCode, subtotal, discount: result.discount });
    }).catch(() => {
      if (signal.aborted) return;
      setCouponCode("");
      setQuote(undefined);
      showToast("Coupon removed. Check the new total before ordering.");
    });
    return () => controller.abort();
  }, [couponCode, couponPending, subtotal, showToast]);

  const toastActive = Boolean(toastMessage);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems,
      subtotal,
      couponCode,
      couponDiscount,
      couponPending,
      checkoutKey,
      mounted,
      toastActive,
      isAuthenticated,
      authChecked,
      setIsAuthenticated,
      showNotice: showToast,
      addItem,
      removeItem,
      updateQuantity,
      applyCouponState,
      clearCart,
    }),
    [
      items,
      totalItems,
      subtotal,
      couponCode,
      couponDiscount,
      couponPending,
      checkoutKey,
      mounted,
      toastActive,
      isAuthenticated,
      authChecked,
      showToast,
      addItem,
      removeItem,
      updateQuantity,
      applyCouponState,
      clearCart,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <>
        {toastMessage && (
          <div
            className="bc-pop fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#111827] px-4 py-3 text-sm font-medium text-white shadow-xl sm:left-auto sm:right-5 sm:w-auto lg:bottom-20"
          >
            <CheckCircle2 className="h-4 w-4 text-[#60A5FA]" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
