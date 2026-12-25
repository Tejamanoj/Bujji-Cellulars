"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AuditLogRecord,
  CategoryRecord,
  CustomizationRecord,
  InventoryTransactionRecord,
  OrderRecord,
  ProductRecord,
  RepairBookingRecord,
  UserSummaryRecord,
} from "@/types/domain";

export interface AdminStatePayload {
  kpis: {
    totalOrders: number;
    totalSales: number;
    pendingOrders: number;
    completedOrders: number;
    totalCustomers: number;
    lowStockProducts: number;
    pendingRepairs: number;
    pendingCustomizations: number;
  };
  products: ProductRecord[];
  categories: CategoryRecord[];
  orders: OrderRecord[];
  repairs: RepairBookingRecord[];
  customizations: CustomizationRecord[];
  customers: (UserSummaryRecord & {
    orderCount: number;
    repairCount: number;
    totalSpent: number;
  })[];
  inventoryTransactions: InventoryTransactionRecord[];
  auditLogs: AuditLogRecord[];
}

// Short-lived per-browser-tab memory cache so switching admin sidebar tabs is instant.
// Never persisted to storage; cleared on 401/403 or explicit refresh().
let adminCache: { data: AdminStatePayload; ts: number } | null = null;
const ADMIN_CACHE_TTL_MS = 15_000;

export function clearAdminClientCache() {
  adminCache = null;
}

export function useAdminState() {
  const router = useRouter();
  const [data, setData] = useState<AdminStatePayload | null>(() =>
    adminCache && Date.now() - adminCache.ts < ADMIN_CACHE_TTL_MS
      ? adminCache.data
      : null
  );
  const [loading, setLoading] = useState<boolean>(
    () => !(adminCache && Date.now() - adminCache.ts < ADMIN_CACHE_TTL_MS)
  );
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    if (!adminCache) setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        adminCache = null;
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error || "Failed to load admin data.");
        return;
      }
      const payload = (await res.json()) as AdminStatePayload;
      adminCache = { data: payload, ts: Date.now() };
      setData(payload);
    } catch {
      setError("Network error loading admin panel.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    const isFresh =
      adminCache && Date.now() - adminCache.ts < ADMIN_CACHE_TTL_MS;
    if (isFresh && adminCache) {
      return () => {
        active = false;
      };
    }

    fetch("/api/admin/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          adminCache = null;
          router.replace("/admin/login");
          return;
        }
        if (!res.ok) {
          const body = (await res.json()) as { error?: string };
          setError(body.error || "Failed to load admin data.");
          return;
        }
        const payload = (await res.json()) as AdminStatePayload;
        adminCache = { data: payload, ts: Date.now() };
        setData(payload);
      })
      .catch(() => {
        if (active) setError("Network error loading admin panel.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  return { data, loading, error, refresh };
}
