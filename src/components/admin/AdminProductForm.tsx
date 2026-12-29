"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  ImagePlus,
  Loader2,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useAdminState } from "@/components/admin/useAdminState";
import { CATEGORY_DYNAMIC_FIELDS } from "@/lib/catalog/verified-catalog";
import { Button } from "@/components/ui/Button";
import type { ProductRecord } from "@/types/domain";

interface OnlineImageCandidate {
  url: string;
  thumbUrl: string;
  title: string;
  source: string;
  license: string;
}

interface AdminProductFormProps {
  mode: "create" | "edit";
  productId?: string;
  duplicateId?: string | null;
}

export function AdminProductForm({
  mode,
  productId,
  duplicateId,
}: AdminProductFormProps) {
  const router = useRouter();
  const { data, loading, refresh } = useAdminState();

  const [initialized, setInitialized] = useState(mode === "create" && !duplicateId);
  const [categorySlug, setCategorySlug] = useState("smartphones");
  const [brand, setBrand] = useState("");
  const [name, setName] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [stockQuantity, setStockQuantity] = useState("5");

  // Photos
  const [photos, setPhotos] = useState<string[]>([]);
  const [mainPhoto, setMainPhoto] = useState<string>("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Online image search
  const [onlineImages, setOnlineImages] = useState<OnlineImageCandidate[]>([]);
  const [searchingImages, setSearchingImages] = useState(false);
  const [savingRemoteUrl, setSavingRemoteUrl] = useState<string | null>(null);
  const [imageSearchNote, setImageSearchNote] = useState("");

  // Collapsible Additional Details
  const [showAdditional, setShowAdditional] = useState(false);
  const [model, setModel] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [warrantyInfo, setWarrantyInfo] = useState("1 Year Official Brand Warranty");
  const [description, setDescription] = useState("");
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [importUrl, setImportUrl] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const populateFromProduct = useCallback((p: ProductRecord, isDuplicate: boolean) => {
    setCategorySlug(p.categorySlug);
    setBrand(p.brand);
    setName(isDuplicate ? `${p.name} (Copy)` : p.name);
    setModel(isDuplicate ? `${p.model}-COPY` : p.model);
    setSellingPrice(String(p.sellingPrice));
    setOriginalPrice(p.originalPrice ? String(p.originalPrice) : "");
    setStockQuantity(String(p.stockQuantity));
    setWarrantyInfo(p.warrantyInfo);
    setDescription(p.description);
    setSpecs({ ...p.specifications });
    const urls = p.images.map((i) => i.url);
    setPhotos(urls);
    setMainPhoto(urls[0] || "");
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!data || initialized) return;
    const targetId = mode === "edit" ? productId : duplicateId;
    const timer = window.setTimeout(() => {
      if (!targetId) {
        setInitialized(true);
        return;
      }
      const found = data.products.find((p) => p.id === targetId);
      if (found) {
        populateFromProduct(found, mode === "create");
      } else {
        setInitialized(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [data, initialized, mode, productId, duplicateId, populateFromProduct]);

  const knownBrands = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.products.map((p) => p.brand))).sort();
  }, [data]);

  const duplicateMatch = useMemo(() => {
    if (!data || mode === "edit" || !name.trim()) return null;
    return (
      data.products.find(
        (p) => p.name.toLowerCase() === name.trim().toLowerCase()
      ) || null
    );
  }, [data, mode, name]);

  const dynamicFields =
    CATEGORY_DYNAMIC_FIELDS[categorySlug] || CATEGORY_DYNAMIC_FIELDS.default;

  const runImageSearch = useCallback(async (brandVal: string, nameVal: string) => {
    const query = [brandVal.trim(), nameVal.trim()].filter(Boolean).join(" ");
    if (query.length < 4) return;
    setSearchingImages(true);
    setImageSearchNote("");
    try {
      const qs = new URLSearchParams({
        brand: brandVal.trim(),
        q: nameVal.trim(),
        category: categorySlug,
      });
      const res = await fetch(`/api/admin/catalog/images?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setImageSearchNote("Could not search online right now. Please upload a photo below.");
        return;
      }
      const body = (await res.json()) as { images?: OnlineImageCandidate[] };
      const list = body.images || [];
      setOnlineImages(list);
      if (list.length === 0) {
        setImageSearchNote("No matching photos found online. Upload or take a photo below.");
      }
    } catch {
      setImageSearchNote("Image search unavailable. Upload or take a photo below.");
    } finally {
      setSearchingImages(false);
    }
  }, [categorySlug]);

  // Auto-trigger image search with debounce after Brand + Product Name are typed
  useEffect(() => {
    if (mode === "edit") return;
    if (brand.trim().length < 2 || name.trim().length < 3) return;
    const timer = window.setTimeout(() => {
      void runImageSearch(brand, name);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [brand, name, mode, runImageSearch]);

  const addPhotoUrl = (url: string) => {
    setPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));
    setMainPhoto((prev) => prev || url);
  };

  const handleSelectOnlineImage = async (candidate: OnlineImageCandidate) => {
    setSavingRemoteUrl(candidate.url);
    setError("");
    try {
      const res = await fetch("/api/admin/catalog/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: candidate.url }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error || "Could not save selected photo to Cloudinary.");
      } else {
        addPhotoUrl(body.url);
        setMessage("Photo saved to Cloudinary.");
      }
    } catch {
      setError("Network error saving selected photo.");
    } finally {
      setSavingRemoteUrl(null);
    }
  };

  const handleLocalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "products");
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error || "Photo upload failed.");
      } else {
        addPhotoUrl(body.url);
        setMessage("Photo uploaded.");
      }
    } catch {
      setError("Network error uploading photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = (url: string) => {
    const next = photos.filter((p) => p !== url);
    setPhotos(next);
    if (mainPhoto === url) {
      setMainPhoto(next[0] || "");
    }
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim()) return;
    setImportingUrl(true);
    setError("");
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
        };
      };
      if (!res.ok || !body.imported) {
        setError(body.error || "Could not import details from URL.");
        return;
      }
      if (body.imported.name && !name) setName(body.imported.name);
      if (body.imported.brand && !brand) setBrand(body.imported.brand);
      if (body.imported.model && !model) setModel(body.imported.model);
      if (body.imported.description && !description) setDescription(body.imported.description);
      if (body.imported.suggestedPrice && !sellingPrice) {
        setSellingPrice(String(body.imported.suggestedPrice));
      }
      setMessage("Specifications imported into Additional Details.");
    } finally {
      setImportingUrl(false);
    }
  };

  const handleSubmit = async (publishNow: boolean) => {
    if (saving) return;
    setError("");
    setMessage("");

    if (!categorySlug) return setError("Please select a category.");
    if (!brand.trim()) return setError("Please enter a brand name.");
    if (name.trim().length < 2) return setError("Please enter the product name.");
    const sellNum = Number(sellingPrice);
    if (!Number.isFinite(sellNum) || sellNum <= 0) {
      return setError("Please enter a valid selling price greater than 0.");
    }
    const stockNum = Number(stockQuantity);
    if (!Number.isFinite(stockNum) || stockNum < 0) {
      return setError("Please enter a valid stock quantity (0 or more).");
    }
    const primaryImage = mainPhoto || photos[0] || "";
    if (!primaryImage) {
      return setError("Please select or upload at least one product photo.");
    }

    setSaving(true);
    try {
      const orderedExtras = photos.filter((p) => p !== primaryImage);
      const payload = {
        name: name.trim(),
        model: model.trim() || name.trim(),
        brand: brand.trim(),
        categorySlug,
        sellingPrice: sellNum,
        originalPrice: originalPrice ? Number(originalPrice) : null,
        purchasePrice: purchasePrice ? Number(purchasePrice) : null,
        stockQuantity: Math.floor(stockNum),
        warrantyInfo: warrantyInfo.trim() || "1 Year Official Brand Warranty",
        description:
          description.trim() ||
          `${brand.trim()} ${name.trim()} available at Bujji Cellulars with official warranty.`,
        imageUrl: primaryImage,
        extraImages: orderedExtras,
        specifications: specs,
        isActive: publishNow,
      };

      const res = await fetch(
        mode === "edit" && productId
          ? `/api/admin/products/${productId}`
          : "/api/admin/products",
        {
          method: mode === "edit" ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const body = (await res.json()) as { product?: { id: string }; error?: string };
      if (!res.ok) {
        setError(body.error || "Could not save product.");
        return;
      }

      if (mode === "create" && body.product?.id && (!publishNow || purchasePrice)) {
        await fetch(`/api/admin/products/${body.product.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(!publishNow ? { isActive: false } : {}),
            ...(purchasePrice ? { purchasePrice: Number(purchasePrice) } : {}),
          }),
        });
      }

      await refresh();
      router.push("/admin/products");
    } catch {
      setError("Network error while saving product.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return <div className="h-96 animate-pulse rounded-2xl bg-white" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Products
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[#111827]">
            {mode === "edit" ? "Edit Product" : "Add Product"}
          </h1>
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
          <Check className="h-4 w-4 shrink-0" />
          {message}
        </div>
      )}
      {duplicateMatch && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          A product named &ldquo;{duplicateMatch.name}&rdquo; already exists. Make sure you aren&apos;t creating a duplicate.
        </div>
      )}

      {/* Main Simple Fields */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-category" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Category *
            </label>
            <select
              id="prod-category"
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="h-12 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-base focus:border-[#2563EB] focus:outline-none"
            >
              {data.categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-brand" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Brand *
            </label>
            <input
              id="prod-brand"
              list="known-brands"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Samsung, Apple, LG"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
            />
            <datalist id="known-brands">
              {knownBrands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prod-name" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Product Name / Model *
            </label>
            <input
              id="prod-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Samsung Galaxy S25 Ultra"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-buy" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Buying Price (Private)
            </label>
            <input
              id="prod-buy"
              type="number"
              min={0}
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              placeholder="₹ Optional (hidden from customers)"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-sell" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Selling Price (₹) *
            </label>
            <input
              id="prod-sell"
              type="number"
              min={1}
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder="₹ e.g. 79900"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prod-stock" className="mb-1.5 block text-sm font-semibold text-[#111827]">
              Stock Quantity *
            </label>
            <input
              id="prod-stock"
              type="number"
              min={0}
              value={stockQuantity}
              onChange={(e) => setStockQuantity(e.target.value)}
              placeholder="e.g. 5"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] px-3.5 text-base focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {/* Simple 3-Option Product Photos */}
        <div className="space-y-3 border-t border-[#E5E7EB] pt-5">
          <p className="text-sm font-semibold text-[#111827]">Product Photos *</p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              disabled={searchingImages}
              onClick={() => void runImageSearch(brand, name)}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-[#2563EB]/40 bg-[#EFF6FF] px-3 text-sm font-semibold text-[#2563EB] transition hover:bg-[#DBEAFE] cursor-pointer disabled:opacity-60"
            >
              {searchingImages ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {searchingImages ? "Searching..." : "Find Photos Online"}
            </button>

            <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-semibold text-[#111827] hover:border-[#2563EB]">
              <ImagePlus className="h-4 w-4 text-[#2563EB]" />
              {uploadingPhoto ? "Uploading..." : "Upload Photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLocalFileUpload}
                className="hidden"
              />
            </label>

            <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-semibold text-[#111827] hover:border-[#2563EB]">
              <Camera className="h-4 w-4 text-[#2563EB]" />
              Take Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleLocalFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Online Search Results Grid */}
          {imageSearchNote && (
            <p className="rounded-xl bg-[#F4F6FA] px-3 py-2 text-xs text-[#64748B]">
              {imageSearchNote}
            </p>
          )}

          {onlineImages.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-3">
              <p className="text-xs font-semibold text-[#111827]">
                Tap a photo below to save it to your store (Cloudinary):
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {onlineImages.map((img) => {
                  const isSavingThis = savingRemoteUrl === img.url;
                  return (
                    <button
                      key={img.url}
                      type="button"
                      disabled={Boolean(savingRemoteUrl)}
                      onClick={() => void handleSelectOnlineImage(img)}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-2 text-left transition hover:border-[#2563EB] cursor-pointer disabled:opacity-60"
                    >
                      <div className="relative h-24 w-full bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.thumbUrl}
                          alt={img.title}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-[#111827]">
                        {isSavingThis ? "Saving..." : img.source}
                      </p>
                      <p className="line-clamp-1 text-[10px] text-[#64748B]">
                        {img.license}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Store Photos */}
          {photos.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((url) => {
                const isMain = url === mainPhoto;
                return (
                  <div
                    key={url}
                    className={`rounded-2xl border p-2.5 bg-white ${
                      isMain ? "border-[#2563EB] ring-2 ring-[#2563EB]/20" : "border-[#E5E7EB]"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt="Selected product"
                      className="h-24 w-full rounded-xl bg-[#F4F6FA] object-contain p-1"
                    />
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setMainPhoto(url)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          isMain
                            ? "bg-[#2563EB] text-white"
                            : "bg-[#F4F6FA] text-[#111827] hover:bg-[#EFF6FF]"
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {isMain ? "Main" : "Set Main"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(url)}
                        aria-label="Remove photo"
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Additional Details */}
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <button
          type="button"
          onClick={() => setShowAdditional((v) => !v)}
          className="flex w-full items-center justify-between text-left text-sm font-bold text-[#111827] cursor-pointer"
        >
          <span>Additional Details (Optional)</span>
          {showAdditional ? (
            <ChevronUp className="h-4 w-4 text-[#64748B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#64748B]" />
          )}
        </button>

        {showAdditional && (
          <div className="mt-4 space-y-4 border-t border-[#E5E7EB] pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111827]">
                  Model Number
                </label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. SM-S938B"
                  className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111827]">
                  Original MRP (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="Optional"
                  className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#111827]">
                  Warranty
                </label>
                <input
                  value={warrantyInfo}
                  onChange={(e) => setWarrantyInfo(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#111827]">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short product description..."
                  className="w-full rounded-xl border border-[#E5E7EB] p-3 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#111827]">Specifications</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {dynamicFields.map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                      {field.label}
                    </label>
                    <input
                      value={specs[field.key] || ""}
                      onChange={(e) =>
                        setSpecs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="h-9 w-full rounded-lg border border-[#E5E7EB] px-2.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-2xl bg-[#F4F6FA] p-3 sm:flex-row">
              <input
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="Paste product link to import specs..."
                className="h-9 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={importingUrl}
                onClick={() => void handleImportUrl()}
              >
                <Globe className="h-3.5 w-3.5" />
                {importingUrl ? "Importing..." : "Import Specs"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Publish Actions */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={saving}
          onClick={() => void handleSubmit(false)}
          className="h-12 w-full sm:w-auto"
        >
          Save Draft
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={saving}
          onClick={() => void handleSubmit(true)}
          className="h-12 w-full sm:w-auto"
        >
          {saving ? "Saving..." : "Publish Product"}
        </Button>
      </div>
    </div>
  );
}
