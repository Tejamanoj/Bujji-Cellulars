import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/data/store-service";
import {
  VERIFIED_REFERENCE_CATALOG,
  fuzzyMatchScore,
  type CatalogSuggestion,
} from "@/lib/catalog/verified-catalog";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const category = (searchParams.get("category") || "").trim();
    const brand = (searchParams.get("brand") || "").trim();

    // 1. Search local database first
    const localProducts = await listProducts({ includeInactive: true });
    const localSuggestions: CatalogSuggestion[] = localProducts.map((p) => ({
      id: p.id,
      source: "LOCAL_DB",
      sourceLabel: "Already in Store Catalog",
      categorySlug: p.categorySlug,
      brand: p.brand,
      name: p.name,
      model: p.model,
      description: p.description,
      warrantyInfo: p.warrantyInfo,
      suggestedPrice: p.sellingPrice,
      specifications: p.specifications,
      features: Object.values(p.specifications).slice(0, 3),
      colors: p.variants
        .map((v) => v.colorName)
        .filter((c): c is string => Boolean(c)),
      variants: p.variants.map((v) => v.name),
      images: p.images.map((i) => i.url),
    }));

    const refSuggestions: CatalogSuggestion[] = VERIFIED_REFERENCE_CATALOG.map(
      (item) => ({ ...item, source: "VERIFIED_CATALOG" })
    );

    const combined = [...refSuggestions, ...localSuggestions];

    const filtered = combined
      .filter((item) => {
        if (category && category !== "all" && item.categorySlug !== category) {
          return false;
        }
        if (
          brand &&
          !item.brand.toLowerCase().includes(brand.toLowerCase()) &&
          fuzzyMatchScore(item.brand, brand) < 10
        ) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        item,
        score: q
          ? fuzzyMatchScore(
              `${item.brand} ${item.name} ${item.model}`,
              q
            )
          : 50,
      }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map(({ item }) => item);

    const brands = Array.from(
      new Set(
        combined
          .filter((i) => !category || category === "all" || i.categorySlug === category)
          .map((i) => i.brand)
      )
    ).sort();

    return NextResponse.json({ suggestions: filtered, brands });
  } catch (error) {
    return handleApiError(error);
  }
}
