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

export function useAdminState() {
  const router = useRouter();
  const [data, setData] = useState<AdminStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/overview");
      if (res.status === 401 || res.status === 403) {
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error || "Failed to load admin data.");
        return;
      }
      const payload = (await res.json()) as AdminStatePayload;
      setData(payload);
    } catch {
      setError("Network error loading admin panel.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          router.replace("/admin/login");
          return;
        }
        if (!res.ok) {
          const body = (await res.json()) as { error?: string };
          setError(body.error || "Failed to load admin data.");
          return;
        }
        const payload = (await res.json()) as AdminStatePayload;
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
