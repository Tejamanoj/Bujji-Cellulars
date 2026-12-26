"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Search, Smartphone, Wrench, X } from "lucide-react";
import type { ProductSummary } from "@/types/store";
import type { CategoryRecord } from "@/types/domain";
import { formatINR } from "@/lib/utilities/cn";
import { EASE_SMOOTH } from "@/components/ui/MotionPrimitives";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const [catalog, setCatalog] = useState<{
    term: string; items: ProductSummary[]; categories: CategoryRecord[]; failed?: boolean;
  } | null>(null);
  const term = query.trim();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ view: "cards", limit: "5", search: term });
        const res = await fetch(`/api/products?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const { items, categories } = await res.json();
        if (!controller.signal.aborted) setCatalog({ term, items, categories });
      } catch {
        if (!controller.signal.aborted) setCatalog({ term, items: [], categories: [], failed: true });
      }
    }, term ? 150 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [open, term]);

  const current = catalog?.term === term ? catalog : null;
  const results = current?.items ?? [];
  const matchedCategories = (current?.categories ?? []).filter(c =>
    c.name.toLowerCase().includes(term.toLowerCase())).slice(0, 4);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/35 backdrop-blur-xs px-4 pt-20 sm:pt-24"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3.5">
              <Search className="h-5 w-5 text-[#64748B]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search smartphones, chargers, TVs, inverters..."
                className="w-full bg-transparent text-sm text-[#111827] placeholder:text-[#64748B] focus:outline-none sm:text-base"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F4F6FA] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5">
              {matchedCategories.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Categories
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {matchedCategories.map((cat) => (
                      <Link
                        key={cat.slug}
                        href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F4F6FA] px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:border-[#2563EB]/40 hover:text-[#2563EB]"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  {query ? "Matching Products" : "Products"}
                </p>
                {results.length === 0 ? (
                  <p className="rounded-xl bg-[#F4F6FA] p-4 text-sm text-[#64748B]">
                    {!current ? "Searching…" : current.failed ? "Could not load products. Please retry." : term ? "No matching products." : "New products coming soon."}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                    {results.map((item) => (
                      <Link
                        key={item.id}
                        href={`/products/${item.slug}`}
                        onClick={onClose}
                        className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-[#F4F6FA]"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#111827]">
                            {item.name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {item.brand} · {item.category}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-[#111827]">
                            {formatINR(item.price)}
                          </span>
                          <ArrowRight className="h-4 w-4 text-[#64748B]" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                <Link
                  href="/shop"
                  onClick={onClose}
                  className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] p-3 text-xs font-medium text-[#111827] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]/40"
                >
                  <Smartphone className="h-4 w-4 text-[#2563EB]" />
                  Browse All Products
                </Link>
                <Link
                  href="/repairs"
                  onClick={onClose}
                  className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] p-3 text-xs font-medium text-[#111827] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]/40"
                >
                  <Wrench className="h-4 w-4 text-[#2563EB]" />
                  Book Mobile Repair
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
