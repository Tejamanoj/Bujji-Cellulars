"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import type { CategoryRecord } from "@/types/domain";
import type { ProductSummary } from "@/types/store";
import { ProductCard } from "@/components/products/ProductCard";
import { readCatalog } from "./ShopIntent";
import { Button } from "@/components/ui/Button";

export function ShopCatalogClient({ initial }: { initial: {
  items: ProductSummary[]; categories: CategoryRecord[]; brands: string[]; total: number;
} }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "all");
  const [brand, setBrand] = useState(searchParams.get("brand") || "all");
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "");
  const [inStockOnly, setInStockOnly] = useState(searchParams.get("inStock") === "true");
  const [sort, setSort] = useState(searchParams.get("sort") || "featured");
  const [page, setPage] = useState(1);

  const useFirstPage = page === 1 && !search && brand === "all" && !minPrice && !maxPrice &&
    !inStockOnly && sort === "featured" && (category === "all" || initial.total === initial.items.length);
  const first = category === "all" ? initial.items : initial.items.filter(p => p.categorySlug === category);
  const firstTotal = category === "all" ? initial.total : first.length;
  const [products, setProducts] = useState<ProductSummary[]>(first);
  const [categories, setCategories] = useState<CategoryRecord[]>(initial.categories);
  const [brands, setBrands] = useState<string[]>(initial.brands);
  const [total, setTotal] = useState(firstTotal);
  const [totalPages, setTotalPages] = useState(Math.max(1,Math.ceil(firstTotal/12)));
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(!useFirstPage);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync URL query params if user clicked navbar category links
  useEffect(() => {
    const paramCat = searchParams.get("category") || "all";
    const paramSearch = searchParams.get("search") || "";
    const timer = window.setTimeout(() => {
      setCategory(paramCat);
      setSearch(paramSearch);
      setBrand(searchParams.get("brand") || "all");
      setSort(searchParams.get("sort") || "featured");
      setMinPrice(searchParams.get("minPrice") || "");
      setMaxPrice(searchParams.get("maxPrice") || "");
      setInStockOnly(searchParams.get("inStock") === "true");
      setPage(1);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const fetchCatalog = useCallback(async (signal: AbortSignal) => {
    setFailed(false);
    if (useFirstPage) {
      const rows = category === "all" ? initial.items : initial.items.filter(p => p.categorySlug === category);
      const count = category === "all" ? initial.total : rows.length;
      setProducts(rows);
      setCategories(initial.categories);
      setBrands(initial.brands);
      setTotal(count);
      setTotalPages(Math.max(1,Math.ceil(count/12)));
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ view: "cards" });
      if (search.trim()) qs.set("search", search.trim());
      if (category !== "all") qs.set("category", category);
      if (brand !== "all") qs.set("brand", brand);
      if (minPrice) qs.set("minPrice", minPrice);
      if (maxPrice) qs.set("maxPrice", maxPrice);
      if (inStockOnly) qs.set("inStock", "true");
      if (sort) qs.set("sort", sort);
      qs.set("page", String(page));
      qs.set("limit", "12");

      const res = await readCatalog(`/api/products?${qs.toString()}`, signal);
      if (!res.ok) throw new Error("Catalogue unavailable");
      if (res.ok) {
        const data = (await res.json()) as {
          items: ProductSummary[];
          total: number;
          totalPages: number;
          categories: CategoryRecord[];
          brands: string[];
        };
        if (signal.aborted) return;
        setProducts(data.items.filter(item => !item.isDemo && !item.slug.startsWith("demo-")));
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setCategories(data.categories);
        setBrands(data.brands);
      }
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [initial, useFirstPage, search, category, brand, minPrice, maxPrice, inStockOnly, sort, page]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchCatalog(controller.signal);
    }, search || minPrice || maxPrice ? 150 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchCatalog, search, minPrice, maxPrice]);

  function chooseCategory(next: string) {
    const qs = new URLSearchParams();
    if (next !== "all") qs.set("category", next);
    if (search.trim()) qs.set("search", search.trim());
    if (brand !== "all") qs.set("brand", brand);
    if (sort !== "featured") qs.set("sort", sort);
    if (minPrice) qs.set("minPrice", minPrice);
    if (maxPrice) qs.set("maxPrice", maxPrice);
    if (inStockOnly) qs.set("inStock", "true");
    setCategory(next);
    setPage(1);
    window.history.pushState(null, "", qs.size ? "/shop?" + qs : "/shop");
  }

  const resetFilters = () => {
    setSearch("");
    setCategory("all");
    setBrand("all");
    setMinPrice("");
    setMaxPrice("");
    setInStockOnly(false);
    setSort("featured");
    setPage(1);
    router.replace("/shop");
  };

  const activeCategoryName =
    category === "all"
      ? "All Electronics & Mobiles"
      : categories.find((c) => c.slug === category)?.name || "Shop";

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E7EB] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Bujji Cellulars Catalog
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#111827]">
            {activeCategoryName}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {loading ? "Loading catalog..." : `${total} ${total === 1 ? "listing" : "listings"}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative basis-full sm:basis-auto sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search brand or model..."
              className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#F4F6FA] pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="Sort products"
            className="h-10 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>

          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-medium text-[#111827] lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => {
            chooseCategory("all");
          }}
          className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            category === "all"
              ? "border-[#2563EB] bg-[#2563EB] text-white"
              : "border-[#E5E7EB] bg-white text-[#64748B] hover:text-[#111827]"
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              chooseCategory(cat.slug);
            }}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              category === cat.slug
                ? "border-[#2563EB] bg-[#2563EB] text-white"
                : "border-[#E5E7EB] bg-white text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:gap-8 lg:grid-cols-12">
        {/* Filters Sidebar */}
        <aside
          className={`lg:col-span-3 space-y-6 ${
            mobileFiltersOpen ? "block" : "hidden lg:block"
          }`}
        >
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111827]">Filters</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            {/* Brand */}
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Brand
              </label>
              <select
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Brands</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Range */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Price Range (₹)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Min ₹"
                  className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Max ₹"
                  className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            {/* Availability */}
            <label className="flex items-center gap-2.5 text-sm font-medium text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-[#E5E7EB] text-[#2563EB] focus:ring-[#2563EB]"
              />
              In Stock Only
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA]"
                />
              ))}
            </div>
          ) : failed ? (
            <p role="alert">Could not load products. Please refresh and try again.</p>
          ) : !brands.length && !total ? (
            <div className="rounded-2xl bg-slate-50 p-8 text-center">
              <h2 className="font-semibold">Products coming soon</h2>
              <p className="mt-2 text-sm">Contact the shop for availability. Repair bookings are open.</p>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-12 text-center">
              <p className="text-base font-semibold text-[#111827]">
                No products match your filters
              </p>
              <p className="mt-1 text-sm text-[#64748B]">
                Try clearing your price range or searching another brand.
              </p>
              <Button onClick={resetFilters} variant="primary" className="mt-5">
                Clear All Filters
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="px-3 text-sm font-medium text-[#64748B]">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
