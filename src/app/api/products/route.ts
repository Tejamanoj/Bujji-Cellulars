import { toSummary } from "@/lib/data/product-summary";
import { NextResponse } from "next/server";
import { getCategories, listProducts } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const category = searchParams.get("category") || undefined;
    const brand = searchParams.get("brand") || undefined;
    const minPriceParam = searchParams.get("minPrice");
    const maxPriceParam = searchParams.get("maxPrice");
    const inStockOnly = searchParams.get("inStock") === "true";
    const sort = searchParams.get("sort") || undefined;
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const limit = Math.min(48, Math.max(1, Number(searchParams.get("limit") || "12")));

    const [filteredProducts, allActiveProducts, categories] = await Promise.all([
      listProducts({
        search,
        category,
        brand,
        minPrice: minPriceParam ? Number(minPriceParam) : undefined,
        maxPrice: maxPriceParam ? Number(maxPriceParam) : undefined,
        inStockOnly,
        sort,
      }),
      listProducts(), // Served from 30s in-memory cache
      getCategories(),
    ]);

    const brands = Array.from(
      new Set(allActiveProducts.map((p) => p.brand))
    ).sort();

    const total = filteredProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const items = filteredProducts.slice(offset, offset + limit);

    return NextResponse.json(
      {
        items: searchParams.get("view") === "cards" ? items.map(toSummary) : items,
        total,
        page,
        totalPages,
        categories: searchParams.get("view") === "cards"
          ? categories.filter(c => allActiveProducts.some(p => p.categorySlug === c.slug))
          : categories,
        brands,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=30, s-maxage=120, stale-while-revalidate=600",
          "CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          "Netlify-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          "Vercel-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
