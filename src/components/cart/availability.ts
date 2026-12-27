import { useEffect, useState } from "react";
import type { CartLineItem } from "./CartProvider";

type Line = Pick<CartLineItem, "productId" | "variantId" | "quantity" | "customizationId" | "maxStock">;
type Stock = { id: string; available: number; variants: { id: string; stockQuantity: number }[] };
export const unavailable = "Out of stock. Please contact the store.";
export const retry = "Could not check stock. Please try again.";

export function remaining(line: Line, others: Line[], stock: Stock[]) {
  if (line.customizationId) return Math.min(20, line.maxStock);
  const row = stock.find(p => p.id === line.productId);
  if (!row) return 0;
  const shared = others.reduce((n, item) => item.productId === line.productId ? n + item.quantity : n, 0);
  const variant = line.variantId ? row.variants.find(v => v.id === line.variantId)?.stockQuantity ?? 0 : row.available;
  return Math.max(0, Math.min(20, row.available - shared, variant));
}

export function problem(quantity: number, limit: number) {
  if (!Number.isInteger(quantity) || quantity < 1) return "Choose a positive whole quantity.";
  if (quantity <= limit) return "";
  return limit ? `You can order up to ${limit} of this item.` : unavailable;
}

export async function checkLines(lines: Line[], signal?: AbortSignal) {
  const ids = [...new Set(lines.flatMap(i => i.productId && !i.customizationId ? [i.productId] : []))];
  const stock: Stock[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const res = await fetch("/api/products/availability", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids.slice(i, i + 100)), cache: "no-store", signal,
    });
    if (!res.ok) throw new Error(retry);
    stock.push(...await res.json());
  }
  return lines.map((line, i) => {
    const limit = remaining(line, lines.filter((_, j) => i !== j), stock);
    return { limit, error: problem(line.quantity, limit) };
  });
}

export function useAvailability(lines: CartLineItem[]) {
  const [result, setResult] = useState<{ lines: CartLineItem[]; checks: Awaited<ReturnType<typeof checkLines>> }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const reload = () => refresh(v => v + 1);
    window.addEventListener("focus", reload);
    checkLines(lines, controller.signal).then(checks => {
      if (!controller.signal.aborted) setResult({ lines, checks });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ lines, checks: lines.map(() => ({ limit: 0, error: retry })) });
    });
    return () => { controller.abort(); window.removeEventListener("focus", reload); };
  }, [lines, version]);
  return {
    checks: result?.lines === lines ? result.checks : undefined,
    reload: () => refresh(v => v + 1),
  };
}
