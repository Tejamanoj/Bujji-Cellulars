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
import { AnimatePresence, motion } from "framer-motion";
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
  mounted: boolean;
  toastActive: boolean;
  isAuthenticated: boolean;
  authChecked: boolean;
  setIsAuthenticated: (val: boolean) => void;
  showNotice: (msg: string) => void;
  addItem: (item: Omit<CartLineItem, "key"> & { key?: string }) => Promise<string>;
  removeItem: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  applyCouponState: (code: string, discount: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "bujji_cellulars_cart_v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const current = useRef<CartLineItem[]>([]);
  const checking = useRef(false);
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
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
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            items?: CartLineItem[];
            couponCode?: string;
            couponDiscount?: number;
          };
          if (Array.isArray(parsed.items)) {
            const items = parsed.items.filter(item => !demoProducts.some(p => p.slug === item.slug && p.name === item.name));
            current.current = items;
            setItems(items);
            if (items.length !== parsed.items.length) { parsed.couponCode = ""; parsed.couponDiscount = 0; }
          }
          if (typeof parsed.couponCode === "string")
            setCouponCode(parsed.couponCode);
          if (typeof parsed.couponDiscount === "number")
            setCouponDiscount(parsed.couponDiscount);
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
        JSON.stringify({ items, couponCode, couponDiscount })
      );
    } catch {
      // Ignore quota errors
    }
  }, [items, couponCode, couponDiscount, mounted]);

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
    setItems(current.current);
  }, [removeItem, showToast]);

  const applyCouponState = useCallback((code: string, discount: number) => {
    setCouponCode(code);
    setCouponDiscount(discount);
  }, []);

  const clearCart = useCallback(() => {
    current.current = [];
    setItems(current.current);
    setCouponCode("");
    setCouponDiscount(0);
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items]
  );

  const toastActive = Boolean(toastMessage);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems,
      subtotal,
      couponCode,
      couponDiscount,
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
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#111827] px-4 py-3 text-sm font-medium text-white shadow-xl sm:left-auto sm:right-5 sm:w-auto lg:bottom-20"
          >
            <CheckCircle2 className="h-4 w-4 text-[#60A5FA]" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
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
