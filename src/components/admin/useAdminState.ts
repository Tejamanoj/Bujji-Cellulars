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
const cache = new Map<string,{data:AdminStatePayload;ts:number}>();
const pending = new Map<string,Promise<AdminStatePayload>>();
const ttl=45_000;
let generation=0;

export function clearAdminClientCache() {
  generation++;
  cache.clear();
  pending.clear();
}

type Scope = "orders" | "repairs" | "customers" | "inventory" | "products" | "all";
type View<S extends Scope> = S extends "all" ? AdminStatePayload :
  S extends "inventory" ? Pick<AdminStatePayload,"products"|"inventoryTransactions"> :
  S extends "products" ? Pick<AdminStatePayload,"products"|"categories"> :
  Pick<AdminStatePayload,Extract<S,keyof AdminStatePayload>>;

function request(scope:Scope) {
  const current = pending.get(scope);
  if (current) return current;
  const version=generation;
  const url="/api/admin/overview"+(scope==="all" ? "" : "?scope="+scope);
  const task=fetch(url,{cache:"no-store",signal:AbortSignal.timeout(20000)}).then(async res=>{
    if (res.status===401 || res.status===403) {
      clearAdminClientCache();
      throw new Error("Session expired");
    }
    if (!res.ok) throw new Error("Could not load admin data.");
    const data=await res.json();
    if (version===generation) cache.set(scope,{data,ts:Date.now()});
    return data;
  }).finally(()=>{if (pending.get(scope)===task) pending.delete(scope);});
  pending.set(scope,task);
  return task;
}

export function useAdminState<S extends Scope = "all">(scope:S="all" as S) {
  const router=useRouter();
  const [data,setData]=useState<View<S>|null>(()=>{
    const item=cache.get(scope);
    return item ? item.data as View<S> : null;
  });
  const [error,setError]=useState("");
  const load=useCallback(async (valid:()=>boolean)=>{
    try {
      const result=await request(scope);
      if (valid()) setData(result as View<S>);
    } catch (e) {
      if (!valid()) return;
      if (e instanceof Error && e.message==="Session expired") router.replace("/admin/login");
      else setError("Could not load admin data. Please retry.");
    }
  },[router,scope]);
  const refresh=useCallback(async()=>{
    clearAdminClientCache();
    setError("");
    await load(()=>true);
  },[load]);
  useEffect(()=>{
    const item = cache.get(scope);
    if (item && Date.now() - item.ts < ttl) return;
    let active=true;
    queueMicrotask(()=>{ if (active) void load(()=>active); });
    return ()=>{active=false;};
  },[scope,load]);
  return {data,loading:!data && !error,error,refresh};
}
