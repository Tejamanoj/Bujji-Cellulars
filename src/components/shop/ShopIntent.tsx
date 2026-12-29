"use client";

import { useEffect } from "react";

// Share only in-flight public card requests. The browser controls freshness.
const pending = new Map<string, Promise<Response>>();

export async function readCatalog(url: string, signal: AbortSignal) {
  const early = pending.get(url);
  if (early) {
    const res = await early.catch(() => null);
    signal.throwIfAborted();
    if (res?.ok) return res.clone();
  }
  return fetch(url, { signal });
}

export function ShopIntent() {
  useEffect(() => {
    function warm(event: Event) {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.origin !== location.origin || link.pathname !== "/shop") return;
      const params = new URLSearchParams(link.search);
      if (Array.from(params.keys()).some(key => key !== "category")) return;
      const category = params.get("category");
      const query = new URLSearchParams({ view: "cards" });
      if (!category || category === "all") return;
      query.set("category", category);
      query.set("sort", "featured");
      query.set("page", "1");
      query.set("limit", "12");
      const url = "/api/products?" + query;
      if (pending.has(url) || pending.size >= 2) return;
      const request = fetch(url, { signal: AbortSignal.timeout(8000) });
      pending.set(url, request);
      const clear = () => { pending.delete(url); };
      void request.then(clear, clear);
    }
    document.addEventListener("pointerdown", warm, true);
    document.addEventListener("focusin", warm);
    return () => {
      document.removeEventListener("pointerdown", warm, true);
      document.removeEventListener("focusin", warm);
    };
  }, []);
  return null;
}
