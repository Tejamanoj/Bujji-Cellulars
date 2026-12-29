"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clearAdminClientCache, type AdminStatePayload } from "./useAdminState";

export function useProductList() {
  const [data,setData] = useState<Pick<AdminStatePayload,"products"|"categories"> | null>(null);
  const [error,setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const router = useRouter();
  const load = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;

    setError("");
    const timer = setTimeout(() => {
      controller.abort();
      setError("Product list timed out. Please retry.");
    },20000);
    try {
      const response = await fetch("/api/admin/products",{cache:"no-store",signal:controller.signal});
      if (response.status===401 || response.status===403) return router.replace("/admin/login");
      if (!response.ok) throw new Error();
      const next = await response.json();
      if (!controller.signal.aborted) setData(next);
    } catch {
      if (!controller.signal.aborted) setError("Could not load products. Please retry.");
    } finally {
      clearTimeout(timer);
    }
  },[router]);
  useEffect(()=>{
    const timer = setTimeout(()=>void load(),0);
    return () => {clearTimeout(timer); active.current?.abort();};
  },[load]);
  const refresh=useCallback(async()=>{clearAdminClientCache();await load();},[load]);
  return {data, loading:!data && !error, refresh, error};
}
