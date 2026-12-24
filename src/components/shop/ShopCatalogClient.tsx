"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import type { CategoryRecord, ProductRecord } from "@/types/domain";
import type { ProductSummary } from "@/types/store";
import { ProductCard } from "@/components/products/ProductCard";
import { Button } from "@/components/ui/Button";

function toSummary(p: ProductRecord): ProductSummary {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    categorySlug: p.categorySlug,
    price: p.sellingPrice,
    originalPrice: p.originalPrice ?? undefined,
    image: p.images[0]?.url || "/images/hero-smartphone.jpg",
    badge: p.isTrending ? "Trending" : p.isFeatured ? "Featured" : undefined,
    inStock: p.stockQuantity > 0,
    rating: p.rating,
    specs: Object.values(p.specifications).slice(0, 3),
    colors: p.variants
      .map((v) => v.colorHex)
      .filter((c): c is string => Boolean(c)),
  };
}

export function ShopCatalogClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "all");
  const [brand, setBrand] = useState(searchParams.get("brand") || "all");
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState(searchParams.get("sort") || "featured");
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync URL query params if user clicked navbar category links
  useEffect(() => {
    const paramCat = searchParams.get("category") || "all";
    const paramSearch = searchParams.get("search") || "";
    const timer = window.setTimeout(() => {
      setCategory(paramCat);
      if (paramSearch) setSearch(paramSearch);
      setPage(1);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (category !== "all") qs.set("category", category);
      if (brand !== "all") qs.set("brand", brand);
      if (minPrice) qs.set("minPrice", minPrice);
      if (maxPrice) qs.set("maxPrice", maxPrice);
      if (inStockOnly) qs.set("inStock", "true");
      if (sort) qs.set("sort", sort);
      qs.set("page", String(page));
      qs.set("limit", "12");

      const res = await fetch(`/api/products?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          items: ProductRecord[];
          total: number;
          totalPages: number;
          categories: CategoryRecord[];
          brands: string[];
        };
        setProducts(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setCategories(data.categories);
        setBrands(data.brands);
      }
    } finally {
      setLoading(false);
    }
  }, [search, category, brand, minPrice, maxPrice, inStockOnly, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCatalog();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchCatalog]);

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
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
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
            {loading ? "Loading catalog..." : `${total} products available`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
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
            setCategory("all");
            setPage(1);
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
              setCategory(cat.slug);
              setPage(1);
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

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Filters Sidebar */}
        <aside
          className={`lg:col-span-3 space-y-6 ${
            mobileFiltersOpen ? "block" : "hidden lg:block"
          }`}
        >
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-5 space-y-5">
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA]"
                />
              ))}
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
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.id} product={toSummary(product)} />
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
