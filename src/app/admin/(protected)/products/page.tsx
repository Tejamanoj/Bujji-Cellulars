"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAdminState } from "@/components/admin/useAdminState";
import { formatINR } from "@/lib/utilities/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function AdminProductsPage() {
  const { data, loading, refresh } = useAdminState("products");

  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [listCategory, setListCategory] = useState("all");
  const [quickPrices, setQuickPrices] = useState<Record<string, string>>({});
  const [quickStocks, setQuickStocks] = useState<Record<string, string>>({});

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleQuickUpdate = async (productId: string) => {
    setError("");
    setMessage("");
    const priceVal = quickPrices[productId];
    const stockVal = quickStocks[productId];
    const payload: Record<string, number> = {};
    if (priceVal !== undefined && priceVal !== "") {
      payload.sellingPrice = Number(priceVal);
    }
    if (stockVal !== undefined && stockVal !== "") {
      payload.stockQuantity = Number(stockVal);
    }
    if (Object.keys(payload).length === 0) return;

    const res = await fetch(`/api/admin/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setMessage("Price / stock updated.");
      setQuickPrices((p) => ({ ...p, [productId]: "" }));
      setQuickStocks((p) => ({ ...p, [productId]: "" }));
      await refresh();
    } else {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Quick update failed.");
    }
  };

  const handleToggleVisibility = async (
    id: string,
    productName: string,
    currentlyActive: boolean
  ) => {
    if (currentlyActive) {
      const ok = window.confirm(
        `Hide "${productName}" from customers? You can show it again anytime.`
      );
      if (!ok) return;
    }
    const res = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !currentlyActive }),
    });
    if (res.ok) {
      setMessage(
        currentlyActive
          ? `"${productName}" hidden from shop.`
          : `"${productName}" is now visible in the shop.`
      );
      await refresh();
    } else {
      setError("Could not update product visibility.");
    }
  };

  const handleDeleteProduct = async (id: string, productName: string) => {
    const ok = window.confirm(
      `Hide "${productName}" from the shop? You can restore it anytime.`
    );
    if (!ok) return;
    const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMessage(`"${productName}" archived.`);
      await refresh();
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName.trim() }),
    });
    if (res.ok) {
      setMessage(`Category "${newCategoryName.trim()}" added.`);
      setNewCategoryName("");
      setShowNewCategory(false);
      await refresh();
    } else {
      setError("Could not create category.");
    }
  };

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    return data.products.filter((p) => {
      if (listCategory !== "all" && p.categorySlug !== listCategory) return false;
      if (listSearch.trim()) {
        const q = listSearch.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.model.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, listCategory, listSearch]);

  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="bb-admin bb-products space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111827] sm:text-3xl">
            Products
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {data.products.length} products in catalog
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowNewCategory((s) => !s)}
          >
            <FolderPlus className="h-4 w-4" />
            New Category
          </Button>
          <ButtonLink href="/admin/products/new" size="lg">
            <Plus className="h-4 w-4" />
            Add Product
          </ButtonLink>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {message}
        </div>
      )}

      {showNewCategory && (
        <form
          onSubmit={handleAddCategory}
          className="flex flex-col gap-3 rounded-2xl border border-[#2563EB]/30 bg-white p-4 sm:flex-row sm:items-center"
        >
          <input
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Category name (e.g. Smartwatches)"
            className="h-11 flex-1 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" className="h-11">
              Save Category
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11"
              onClick={() => setShowNewCategory(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
            placeholder="Search products..."
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          value={listCategory}
          onChange={(e) => setListCategory(e.target.value)}
          className="h-11 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
        >
          <option value="all">All Categories</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Product Cards */}
      <div className="bb-totals">
        <span>Results <strong>{filteredProducts.length}</strong></span>
        <span>Published <strong>{filteredProducts.filter(product => product.isActive).length}</strong></span>
        <span>Hidden <strong>{filteredProducts.filter(product => !product.isActive).length}</strong></span>
      </div>
      {!filteredProducts.length && <p role="status">No products match this selection.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filteredProducts.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.images[0]?.url || "/images/hero-smartphone.jpg"}
                  alt={p.name}
                  className="h-14 w-14 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] object-contain p-1"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#111827]">
                    {p.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {p.brand} &middot; {p.category}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge
                      variant={
                        p.stockQuantity === 0
                          ? "neutral"
                          : p.stockQuantity <= p.lowStockThreshold
                          ? "blue"
                          : "success"
                      }
                    >
                      {formatINR(p.sellingPrice)} &bull; {p.stockQuantity} in stock
                    </Badge>
                    {!p.isActive && <Badge variant="neutral">Hidden / Draft</Badge>}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={`/admin/products/${p.id}/edit`}
                  title="Edit product"
                  aria-label={`Edit ${p.name}`}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <Link
                  href={`/admin/products/new?duplicate=${encodeURIComponent(p.id)}`}
                  title="Duplicate product"
                  aria-label={`Duplicate ${p.name}`}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <Copy className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    void handleToggleVisibility(p.id, p.name, p.isActive)
                  }
                  title={p.isActive ? "Hide product" : "Show product again"}
                  aria-label={p.isActive ? `Hide ${p.name}` : `Show ${p.name}`}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer"
                >
                  {p.isActive ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteProduct(p.id, p.name)}
                  aria-label={`Archive ${p.name}`}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-[#E5E7EB] pt-3">
              <input
                type="number"
                placeholder="New ₹"
                value={quickPrices[p.id] || ""}
                onChange={(e) =>
                  setQuickPrices((prev) => ({ ...prev, [p.id]: e.target.value }))
                }
                className="h-10 rounded-lg border border-[#E5E7EB] px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
              <input
                type="number"
                placeholder="New Qty"
                value={quickStocks[p.id] || ""}
                onChange={(e) =>
                  setQuickStocks((prev) => ({ ...prev, [p.id]: e.target.value }))
                }
                className="h-10 rounded-lg border border-[#E5E7EB] px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => handleQuickUpdate(p.id)}
                className="h-10"
              >
                Save
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
