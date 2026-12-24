"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useAdminState } from "@/components/admin/useAdminState";
import {
  CATEGORY_DYNAMIC_FIELDS,
  type CatalogSuggestion,
} from "@/lib/catalog/verified-catalog";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function AdminProductsPage() {
  const { data, loading, refresh } = useAdminState();

  // Simplified Smart Add State
  const [categorySlug, setCategorySlug] = useState("smartphones");
  const [finderQuery, setFinderQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CatalogSuggestion[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedSource, setSelectedSource] = useState<string>("");

  // Import from URL
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [showUrlImport, setShowUrlImport] = useState(false);

  // Core Form Fields
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [stockQuantity, setStockQuantity] = useState("5");
  const [warrantyInfo, setWarrantyInfo] = useState("1 Year Official Brand Warranty");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("/images/hero-smartphone.jpg");
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Category creation & List Filters
  const [newCategoryName, setNewCategoryName] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [listCategory, setListCategory] = useState("all");
  const [quickPrices, setQuickPrices] = useState<Record<string, string>>({});
  const [quickStocks, setQuickStocks] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const dynamicFields =
    CATEGORY_DYNAMIC_FIELDS[categorySlug] || CATEGORY_DYNAMIC_FIELDS.default;

  // Smart autocomplete search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearching(true);
      const qs = new URLSearchParams({
        category: categorySlug,
        ...(finderQuery.trim() ? { q: finderQuery.trim() } : {}),
      });
      fetch(`/api/admin/catalog/search?${qs.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            body: {
              suggestions?: CatalogSuggestion[];
              brands?: string[];
            } | null
          ) => {
            if (!body) return;
            setSuggestions(body.suggestions || []);
            setAvailableBrands(body.brands || []);
          }
        )
        .finally(() => setSearching(false));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [categorySlug, finderQuery]);

  const applySuggestion = (s: CatalogSuggestion) => {
    setName(s.name);
    setBrand(s.brand);
    setModel(s.model);
    setDescription(s.description);
    setWarrantyInfo(s.warrantyInfo);
    setSellingPrice(s.suggestedPrice ? String(s.suggestedPrice) : "");
    setImageUrl(s.images[0] || "/images/hero-smartphone.jpg");
    setSpecs({ ...s.specifications });
    setSelectedSource(s.sourceLabel);
    setMessage(`Auto-filled "${s.name}" from ${s.sourceLabel}. Just confirm price & stock.`);
    setError("");
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim()) return;
    setImporting(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/catalog/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl.trim() }),
      });
      const body = (await res.json()) as {
        error?: string;
        imported?: {
          name?: string;
          brand?: string;
          model?: string;
          description?: string;
          suggestedPrice?: number;
          images?: string[];
          sourceUrl?: string;
        };
      };
      if (!res.ok || !body.imported) {
        setError(body.error || "Could not import product details from URL.");
        return;
      }
      if (body.imported.name) setName(body.imported.name);
      if (body.imported.brand) setBrand(body.imported.brand);
      if (body.imported.model) setModel(body.imported.model);
      if (body.imported.description) setDescription(body.imported.description);
      if (body.imported.suggestedPrice)
        setSellingPrice(String(body.imported.suggestedPrice));
      if (body.imported.images?.[0]) setImageUrl(body.imported.images[0]);
      setSelectedSource(`Imported from ${body.imported.sourceUrl}`);
      setMessage("Metadata imported! Review price, stock, and specifications before publishing.");
    } catch {
      setError("Network error during URL import.");
    } finally {
      setImporting(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "products");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error || "Image upload failed.");
      } else {
        setImageUrl(body.url);
      }
    } finally {
      setUploadingImage(false);
    }
  };

  const duplicateMatch = useMemo(() => {
    if (!data || (!name.trim() && !model.trim())) return null;
    return (
      data.products.find(
        (p) =>
          (model.trim() &&
            p.model.toLowerCase() === model.trim().toLowerCase()) ||
          (name.trim() && p.name.toLowerCase() === name.trim().toLowerCase())
      ) || null
    );
  }, [data, name, model]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          model: model.trim() || "STANDARD",
          brand: brand.trim(),
          categorySlug,
          sellingPrice: Number(sellingPrice),
          originalPrice: originalPrice ? Number(originalPrice) : null,
          stockQuantity: Number(stockQuantity),
          warrantyInfo: warrantyInfo.trim() || "1 Year Brand Warranty",
          description:
            description.trim() ||
            `${brand.trim()} ${name.trim()} available at Bujji Cellulars with official warranty.`,
          imageUrl,
          specifications: specs,
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error || "Could not publish product.");
      } else {
        setMessage("Product published to store!");
        setName("");
        setModel("");
        setBrand("");
        setSellingPrice("");
        setOriginalPrice("");
        setDescription("");
        setSpecs({});
        setSelectedSource("");
        setFinderQuery("");
        await refresh();
      }
    } finally {
      setSaving(false);
    }
  };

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
      setMessage("Product price / stock updated.");
      setQuickPrices((p) => ({ ...p, [productId]: "" }));
      setQuickStocks((p) => ({ ...p, [productId]: "" }));
      await refresh();
    } else {
      setError("Quick update failed.");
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
      await refresh();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) await refresh();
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
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
          1-Minute Smart Product Studio
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#111827] sm:text-3xl">
          Products &amp; Smart Finder
        </h1>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {message}
        </div>
      )}

      {/* Simplified Smart Add Workflow */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#2563EB]" />
            <h2 className="text-lg font-bold text-[#111827]">
              Add Product Quickly
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowUrlImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] px-3 py-1.5 text-xs font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            Import from URL
          </button>
        </div>

        {/* Optional Import from URL */}
        {showUrlImport && (
          <div className="rounded-2xl border border-[#2563EB]/25 bg-[#EFF6FF]/60 p-4 space-y-2">
            <p className="text-xs font-semibold text-[#111827]">
              Paste an official manufacturer or authorized distributor product URL (JSON-LD metadata)
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://www.samsung.com/in/smartphones/..."
                className="h-10 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                disabled={importing}
                onClick={handleImportUrl}
                className="h-10"
              >
                {importing ? "Fetching..." : "Import Details"}
              </Button>
            </div>
          </div>
        )}

        {/* Step 1: Category & Smart Finder Search */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
              1. Category
            </label>
            <select
              value={categorySlug}
              onChange={(e) => {
                setCategorySlug(e.target.value);
                setSpecs({});
              }}
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] px-3 text-sm font-medium focus:border-[#2563EB] focus:bg-white focus:outline-none"
            >
              {data.categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-8">
            <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
              2. Search Brand or Model (Auto-fills Specs &amp; Image)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={finderQuery}
                onChange={(e) => setFinderQuery(e.target.value)}
                placeholder="Type e.g. Samsung S25, iPhone 16, LG OLED, Luminous..."
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] pl-10 pr-4 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Brand quick-filter chips */}
        {availableBrands.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#64748B] mr-1">
              Brands:
            </span>
            {availableBrands.slice(0, 8).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setFinderQuery(b)}
                className="rounded-full border border-[#E5E7EB] bg-[#F4F6FA] px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
              >
                {b}
              </button>
            ))}
          </div>
        )}

        {/* Suggestions Grid */}
        {suggestions.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {suggestions.slice(0, 4).map((s) => (
              <button
                key={`${s.source}-${s.id}`}
                type="button"
                onClick={() => applySuggestion(s)}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] p-3 text-left transition-all hover:border-[#2563EB] hover:bg-[#EFF6FF]/60 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-semibold text-[#111827]">
                    {s.name}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {s.brand} &middot; {s.model}
                  </p>
                  <span className="mt-1 inline-block text-[10px] font-semibold text-[#2563EB]">
                    {searching ? "Searching..." : s.source === "LOCAL_DB" ? "In Store" : "Auto-Fill"}
                  </span>
                </div>
                {s.suggestedPrice && (
                  <span className="text-xs font-bold text-[#111827]">
                    {formatINR(s.suggestedPrice)}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Step 3: Core Publish Form */}
        <form onSubmit={handleAddProduct} className="space-y-4 border-t border-[#E5E7EB] pt-5">
          {duplicateMatch && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
              Heads up: A similar product already exists in your store (
              <strong>{duplicateMatch.name}</strong> — Stock:{" "}
              {duplicateMatch.stockQuantity}). Consider updating stock below instead.
            </div>
          )}

          {selectedSource && (
            <p className="text-xs font-medium text-[#2563EB]">
              Source: {selectedSource}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Brand *"
              className="h-11 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product Name *"
              className="h-11 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none lg:col-span-2"
            />
            <input
              required
              type="number"
              min={1}
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder="Selling Price (₹) *"
              className="h-11 rounded-xl border border-[#E5E7EB] px-3 text-sm font-semibold focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              type="number"
              min={0}
              value={stockQuantity}
              onChange={(e) => setStockQuantity(e.target.value)}
              placeholder="Stock Qty *"
              className="h-11 rounded-xl border border-[#E5E7EB] px-3 text-sm font-semibold focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {/* Dynamic Category-Specific Specs */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Specifications ({categorySlug.replace(/-/g, " ")})
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {dynamicFields.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={specs[field.key] || ""}
                    onChange={(e) =>
                      setSpecs((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible Advanced Options */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#111827] cursor-pointer"
            >
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              Optional Details (Model, MRP, Image Upload, Description)
            </button>

            {showAdvanced && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl border border-[#E5E7EB] p-4 sm:grid-cols-2">
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Model Number (e.g. SM-S931B)"
                  className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="Original MRP (₹)"
                  className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  value={warrantyInfo}
                  onChange={(e) => setWarrantyInfo(e.target.value)}
                  placeholder="Warranty details"
                  className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#2563EB]/40 bg-[#F4F6FA] px-3 text-xs font-medium text-[#2563EB]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingImage ? "Uploading..." : "Upload Custom Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short product description..."
                  className="sm:col-span-2 rounded-xl border border-[#E5E7EB] p-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Preview"
                className="h-11 w-11 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] object-contain p-1"
              />
              <span className="text-xs text-[#64748B]">
                Selected image ready
              </span>
            </div>

            <Button type="submit" size="lg" disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Publishing..." : "Publish Product"}
            </Button>
          </div>
        </form>
      </div>

      {/* Add Category Quick Bar */}
      <form
        onSubmit={handleAddCategory}
        className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center"
      >
        <input
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          placeholder="Add a new category (e.g. Smartwatches)"
          className="h-10 flex-1 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
        />
        <Button type="submit" variant="secondary" size="sm" className="h-10">
          Create Category
        </Button>
      </form>

      {/* Mobile-friendly Product List with Inline Quick Edit */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Filter store products..."
              className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={listCategory}
            onChange={(e) => setListCategory(e.target.value)}
            className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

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
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] object-contain p-1"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#111827]">
                      {p.name}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {p.brand} &middot; {p.category}
                    </p>
                    <Badge
                      variant={
                        p.stockQuantity === 0
                          ? "neutral"
                          : p.stockQuantity <= p.lowStockThreshold
                          ? "blue"
                          : "success"
                      }
                      className="mt-1"
                    >
                      {formatINR(p.sellingPrice)} &bull; {p.stockQuantity} in stock
                    </Badge>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct(p.id)}
                  aria-label={`Archive ${p.name}`}
                  className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#E5E7EB] pt-3">
                <input
                  type="number"
                  placeholder="New ₹"
                  value={quickPrices[p.id] || ""}
                  onChange={(e) =>
                    setQuickPrices((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  className="h-9 rounded-lg border border-[#E5E7EB] px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  placeholder="New Qty"
                  value={quickStocks[p.id] || ""}
                  onChange={(e) =>
                    setQuickStocks((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  className="h-9 rounded-lg border border-[#E5E7EB] px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleQuickUpdate(p.id)}
                  className="h-9"
                >
                  Save
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
