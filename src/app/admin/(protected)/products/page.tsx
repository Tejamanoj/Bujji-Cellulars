"use client";

import { pastedSpecs } from "@/lib/catalog/specifications";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { useProductList } from "@/components/admin/useProductList";
import {
  CATEGORY_DYNAMIC_FIELDS,
  type CatalogSuggestion,
} from "@/lib/catalog/verified-catalog";
import { formatINR } from "@/lib/utilities/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function AdminProductsPage() {
  const { data, loading, refresh, error: loadError } = useProductList();

  // Simplified Smart Add State
  const [editing, setEditing] = useState<{id:string;name:string;isActive:boolean} | null>(null);
  const [categorySlug, setCategorySlug] = useState("smartphones");
  const [finderQuery, setFinderQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CatalogSuggestion[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedSource, setSelectedSource] = useState<string>("");

  // Import from URL
  const [options, setOptions] = useState<Record<string,string[]>>({});
  const [specText, setSpecText] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [showUrlImport, setShowUrlImport] = useState(false);

  // Core Form Fields
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [stockQuantity, setStockQuantity] = useState("5");
  const [warrantyInfo, setWarrantyInfo] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("/images/hero-smartphone.jpg");
  const [extraImages, setExtraImages] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);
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

  const visibleFields = [...dynamicFields, ...Object.keys(specs)
    .filter(key => !dynamicFields.some(field => field.key === key))
    .map(key => ({key, label:key, placeholder:"Leave blank to omit"}))];

  const fillFromText = () => {
    const found = pastedSpecs(specText, categorySlug);
    const additions = Object.entries(found).filter(([key]) => !specs[key]?.trim());
    if (!additions.length) {
      setError("No new specifications found. Try one label and value per line, such as RAM: 8 GB.");
      setMessage("");
      return;
    }
    setSpecs(prev => ({...prev, ...Object.fromEntries(additions)}));
    setSpecText("");
    setError("");
    setMessage(`Filled ${additions.length} missing fields. Check the model and variant before saving.`);
  };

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
    if (editing) {setSpecs(prev=>({...prev,...s.specifications}));return;}
    setName(s.name);
    setBrand(s.brand);
    setModel(s.model);
    setDescription(s.description);
    setWarrantyInfo(s.warrantyInfo);
    setSellingPrice(s.suggestedPrice ? String(s.suggestedPrice) : "");
    setImageUrl(s.images[0] || "/images/hero-smartphone.jpg");
    setOptions({});
    setSpecText("");
    setSpecs({ ...s.specifications });
    setSelectedSource(s.sourceLabel);
    setMessage(`Auto-filled "${s.name}" from ${s.sourceLabel}. Just confirm price & stock.`);
    setError("");
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim() || importing || saving) return;
    if (!editing && (name || brand || description || sellingPrice || purchasePrice || extraImages.length || Object.keys(specs).length)
      && !window.confirm("Replace the current product form with the imported details? Unsaved edits will be cleared on success.")) return;
    setImporting(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/catalog/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl.trim(), categorySlug }),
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
          specifications?: Record<string,string>;
          options?: Record<string,string[]>;
          specsUrl?: string;
          referenceUsed?: boolean;
          sourceUrl?: string;
        };
      };
      if (!res.ok || !body.imported) {
        setError(body.error || "Could not import product details from URL.");
        return;
      }
      const item = body.imported;
      const values = item.specifications ?? {};
      const count = Object.keys(values).length;
      if (editing) {
        if (!count) { setError("No specifications found. Your existing product is unchanged."); return; }
        if (!window.confirm("Merge specifications from " + item.name + " into " + editing.name + "? Matching fields will be replaced. Price, stock and photos stay unchanged.")) return;
        setSpecs(prev=>({...prev,...values}));
        setOptions(item.options || {});
        setSelectedSource((item.referenceUsed ? "Includes saved manufacturer specifications · " : "") + (item.specsUrl || item.sourceUrl || ""));
        if (item.model && (!model || model === "STANDARD")) setModel(item.model);
        setMessage("Specifications merged. Review before saving changes.");
        return;
      }
      setName(item.name || "");
      setBrand(item.brand || "");
      setModel(item.model || "");
      setDescription(item.description && item.description.length >= 10 ? item.description : "");
      setSellingPrice(item.suggestedPrice ? String(item.suggestedPrice) : "");
      setPurchasePrice("");
      setOriginalPrice("");
      setStockQuantity("");
      setWarrantyInfo(values.Warranty?.slice(0, 200) || "");
      setImageUrl(item.images?.[0] || "/images/hero-smartphone.jpg");
      setExtraImages(item.images?.slice(1) || []);
      if (item.specsUrl) setCategorySlug("smartphones");
      setOptions(item.options || {});
      setSpecs(values);
      setSpecText("");
      setSelectedSource(item.specsUrl
        ? `${item.referenceUsed ? "Includes saved manufacturer specifications" : "Manufacturer specifications"} · ${item.specsUrl}`
        : `Imported from ${item.sourceUrl}`);
      setShowAdvanced(true);
      setMessage(count
        ? `Imported ${count} specifications. Review the exact variant, price and stock before publishing.`
        : "No specifications found on this page. Try the technical specifications link.");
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
        setExtraImages((prev) => (prev.includes(body.url!) ? prev : [body.url!, ...prev]));
      }
    } finally {
      setUploadingImage(false);
    }
  };

  const loadProduct = (p: NonNullable<typeof data>["products"][number], edit:boolean) => {
    if (saving || importing || uploadingImage) return;
    if ((name || editing || brand || description) && !window.confirm("Replace unsaved form changes?")) return;
    setEditing(edit ? {id:p.id, name:p.name, isActive:p.isActive} : null);
    setShowAdvanced(true);
    setSelectedSource("");
    setImportUrl("");
    setFinderQuery("");
    setError("");
    setPurchasePrice("");
    setCategorySlug(p.categorySlug);
    setName(edit ? p.name : `${p.name} (Copy)`);
    setBrand(p.brand);
    setModel(edit ? p.model : `${p.model}-COPY`);
    setSellingPrice(String(p.sellingPrice));
    setOriginalPrice(p.originalPrice ? String(p.originalPrice) : "");
    setStockQuantity(String(p.stockQuantity));
    setWarrantyInfo(p.warrantyInfo);
    setDescription(p.description);
    setOptions({});
    setSpecText("");
    setSpecs({ ...p.specifications });
    const urls = p.images.map((i) => i.url);
    setImageUrl(urls[0] || "/images/hero-smartphone.jpg");
    setExtraImages(urls);
    setMessage(edit ? "Editing " + p.name + ". Change stock separately in Inventory." : "Copied " + p.name);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleVisibility = async (id: string, productName: string, currentlyActive: boolean) => {
    if (currentlyActive) {
      const ok = window.confirm(`Hide "${productName}" from customers? You can show it again anytime.`);
      if (!ok) return;
    }
    const res = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !currentlyActive }),
    });
    if (res.ok) {
      setMessage(currentlyActive ? `"${productName}" is now hidden from the shop.` : `"${productName}" is now visible in the shop.`);
      await refresh();
    } else {
      setError("Could not change product visibility.");
    }
  };

  const duplicateMatch = useMemo(() => {
    if (editing || !data || (!name.trim() && !model.trim())) return null;
    return (
      data.products.find(
        (p) =>
          (model.trim() &&
            p.model.toLowerCase() === model.trim().toLowerCase()) ||
          (name.trim() && p.name.toLowerCase() === name.trim().toLowerCase())
      ) || null
    );
  }, [data, name, model, editing]);

  const resetForm = () => {
    setEditing(null);
    setShowAdvanced(false);
    setName("");
    setModel("");
    setBrand("");
    setSellingPrice("");
    setPurchasePrice("");
    setOriginalPrice("");
    setDescription("");
    setExtraImages([]);
    setOptions({});
    setSpecs({});
    setSelectedSource("");
    setSpecText("");
    setImageUrl("/images/hero-smartphone.jpg");
    setWarrantyInfo("");
    setStockQuantity("");
    setImportUrl("");
    setFinderQuery("");
  };

  const submitProduct = async (publishNow: boolean) => {
    if (saving || importing) return;
    const unselected = Object.keys(options).filter(key => options[key].length && !specs[key]?.trim());
    if (publishNow && unselected.length) {
      setError("Select your stock's " + unselected.join(" and ") + " and check its price before publishing.");
      return;
    }
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await fetch(editing ? "/api/admin/products/" + encodeURIComponent(editing.id) : "/api/admin/products", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          model: model.trim() || "STANDARD",
          brand: brand.trim(),
          categorySlug,
          sellingPrice: Number(sellingPrice),
          originalPrice: originalPrice ? Number(originalPrice) : null,
          stockQuantity: Number(stockQuantity),
          warrantyInfo: warrantyInfo.trim() || "Ask the shop for warranty details",
          description:
            description.trim() ||
            `${brand.trim()} ${name.trim()} at Bujji Cellulars.`,
          imageUrl,
          specifications: Object.fromEntries(Object.entries(specs)
            .filter(([, value]) => value.trim()).map(([k,v]) => [k,v.trim()])),
          extraImages,
          isActive: publishNow,
          purchasePrice: purchasePrice.trim() ? Number(purchasePrice) : null,
        }),
      });
      const body = (await res.json()) as { product?: { id: string }; error?: string };
      if (!res.ok) {
        setError(body.error || "Could not save product.");
      } else {
        setMessage(publishNow ? "Product published to live shop!" : "Saved as draft (hidden from customers).");
        if (editing) setMessage(publishNow ? "Product updated." : "Product saved as draft.");
        resetForm();
        await refresh();
      }
    } catch {
      setError("Could not confirm the update. Refresh before retrying.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitProduct(true);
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

  const handleDeleteProduct = async (id: string, productName: string) => {
    const ok = window.confirm(`Hide "${productName}" from the shop? You can restore it anytime.`);
    if (!ok) return;
    const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMessage(`"${productName}" hidden from shop.`);
      await refresh();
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

  if (!loading && loadError) {
    return <AdminLoadError message={loadError} retry={refresh} />;
  }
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
              {editing ? "Edit " + editing.name : "Add Product Quickly"}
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

        {editing && <Button type="button" variant="outline" disabled={saving || importing || uploadingImage}
          onClick={() => {resetForm();setMessage("");setError("");}}>Cancel edit</Button>}
        {/* Optional Import from URL */}
        {showUrlImport && (
          <div className="rounded-2xl border border-[#2563EB]/25 bg-[#EFF6FF]/60 p-4 space-y-2">
            <p className="text-xs font-semibold text-[#111827]">
              Choose the category below first, then paste the exact product or specifications page.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                disabled={importing}
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://www.samsung.com/in/smartphones/..."
                className="h-10 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                disabled={importing || saving || !importUrl.trim()}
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
              disabled={importing}
              value={categorySlug}
              onChange={(e) => {
                setCategorySlug(e.target.value);
                setSpecText("");
                setSelectedSource("");
                setOptions({});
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
              disabled={!!editing}
              title={editing ? "Use Inventory to change stock" : "Stock quantity"}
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
            <p role="status" className="text-sm text-slate-600">
              {Object.values(specs).filter(v => v.trim()).length} specifications filled. Unlisted details are optional.
            </p>
            {Object.values(options).some(values => values.length > 1) && (
              <div className="space-y-3 rounded-xl border border-blue-100 bg-white p-3">
                <p className="text-sm font-semibold">Choose the exact variant you stock. Check its selling price separately.</p>
                {Object.entries(options).filter(([,values]) => values.length > 1).map(([key,values]) => (
                  <div key={key} className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">{key}</span>
                    {values.map(value => (
                      <button key={value} type="button" aria-pressed={specs[key] === value}
                        onClick={() => setSpecs(prev => ({...prev,[key]:value}))}
                        className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-600 aria-pressed:text-white">
                        {value}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <details key={selectedSource} className="rounded-xl border border-blue-100 bg-white p-3">
              <summary className="cursor-pointer text-sm font-semibold text-blue-700">Optional manual import</summary>
              <p className="mt-2 text-xs text-slate-600">Copy the specifications table for one variant. Existing values stay unchanged.</p>
              <textarea aria-label="Paste specifications" rows={5} maxLength={30000}
                className="my-2 w-full rounded-lg border border-slate-200 p-3 text-sm"
                value={specText} onChange={e => setSpecText(e.target.value)}
                placeholder={"RAM: 8 GB\nStorage: 128 GB\nBattery: 5000 mAh"} />
              <Button type="button" size="sm" disabled={!specText.trim() || importing} onClick={fillFromText}>
                Fill missing specifications
              </Button>
            </details>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {visibleFields.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    aria-label={field.label}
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
                <input
                  type="number"
                  min={0}
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder={editing ? "New buying price (leave blank to keep)" : "Buying Price ₹ (private)"}
                  className="h-10 rounded-xl border border-[#E5E7EB] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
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

          {/* Direct Camera & Gallery Upload + Multiple Photos */}
          <div className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-semibold text-[#111827] hover:border-[#2563EB]">
                <Camera className="h-4 w-4 text-[#2563EB]" />
                {uploadingImage ? "Uploading..." : "Take Photo"}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-semibold text-[#111827] hover:border-[#2563EB]">
                <ImagePlus className="h-4 w-4 text-[#2563EB]" />
                Choose from Gallery
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-semibold text-[#2563EB] cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                {showPreview ? "Hide Preview" : "Preview"}
              </button>
            </div>
            {extraImages.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {extraImages.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setImageUrl(url)}
                    className={`relative h-12 w-12 overflow-hidden rounded-xl border bg-white p-1 cursor-pointer ${
                      imageUrl === url ? "border-[#2563EB] ring-2 ring-[#2563EB]/25" : "border-[#E5E7EB]"
                    }`}
                    title="Tap to set as main photo"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Uploaded" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {showPreview && (
            <div className="flex items-center gap-4 rounded-2xl border border-[#2563EB]/30 bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="Live preview" className="h-20 w-20 rounded-xl bg-[#F4F6FA] object-contain p-2" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#2563EB]">{brand || "Brand"}</p>
                <p className="text-base font-bold text-[#111827]">{name || "Product Name"}</p>
                <p className="text-lg font-bold text-[#111827]">{sellingPrice ? formatINR(Number(sellingPrice)) : "₹0"}</p>
                <p className="text-xs text-[#64748B]">{stockQuantity || 0} in stock</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={saving || importing || uploadingImage}
              onClick={() => {
                if (!editing?.isActive || window.confirm("Save changes and hide this product from customers?")) void submitProduct(false);
              }}
            >
              {editing?.isActive ? "Save & hide" : "Save Draft"}
            </Button>
            <Button type="submit" size="lg" disabled={saving || importing || uploadingImage}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : editing?.isActive ? "Save changes" : "Save & Publish"}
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
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    loading="lazy" decoding="async" src={p.images[0]?.url || "/images/hero-smartphone.jpg"}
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
                  <button
                    type="button"
                    disabled={saving || importing || uploadingImage}
                    onClick={() => loadProduct(p,true)}
                    className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
                  >Edit</button>
                  <button type="button"
                    onClick={() => loadProduct(p,false)}
                    title="Duplicate product"
                    aria-label={`Duplicate ${p.name}`}
                    className="rounded-lg p-2 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleVisibility(p.id, p.name, p.isActive)}
                    title={p.isActive ? "Hide product" : "Show product again"}
                    aria-label={p.isActive ? `Hide ${p.name}` : `Show ${p.name}`}
                    className="rounded-lg p-2 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer"
                  >
                    {p.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
