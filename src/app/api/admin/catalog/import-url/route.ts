import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

function extractMetaContent(html: string, property: string): string {
  const regex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const reverseRegex = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
    "i"
  );
  return html.match(regex)?.[1]?.trim() || html.match(reverseRegex)?.[1]?.trim() || "";
}

function parseJsonLdProduct(html: string): {
  name?: string;
  brand?: string;
  model?: string;
  description?: string;
  images?: string[];
  price?: number;
} | null {
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]) as Record<string, unknown> | Record<string, unknown>[];
      const candidates = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed["@graph"])
        ? (parsed["@graph"] as Record<string, unknown>[])
        : [parsed];

      for (const node of candidates) {
        if (!node || typeof node !== "object") continue;
        const type = node["@type"];
        const isProduct =
          type === "Product" ||
          (Array.isArray(type) && type.includes("Product"));
        if (!isProduct) continue;

        const brandVal = node.brand;
        const brandName =
          typeof brandVal === "string"
            ? brandVal
            : typeof brandVal === "object" && brandVal !== null && "name" in brandVal
            ? String((brandVal as { name?: unknown }).name || "")
            : undefined;

        const rawImages = node.image;
        const images = Array.isArray(rawImages)
          ? rawImages.filter((x): x is string => typeof x === "string")
          : typeof rawImages === "string"
          ? [rawImages]
          : [];

        const offers = node.offers as
          | { price?: string | number }
          | { price?: string | number }[]
          | undefined;
        const rawPrice = Array.isArray(offers)
          ? offers[0]?.price
          : offers?.price;

        return {
          name: typeof node.name === "string" ? node.name : undefined,
          brand: brandName,
          model:
            typeof node.model === "string"
              ? node.model
              : typeof node.sku === "string"
              ? node.sku
              : undefined,
          description:
            typeof node.description === "string" ? node.description : undefined,
          images,
          price: rawPrice ? Number(rawPrice) : undefined,
        };
      }
    } catch {
      // Skip malformed JSON-LD block
    }
  }
  return null;
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const ip = getClientIp(req);
    const limit = checkRateLimit(`import-url:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded for URL import. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { url?: string };
    if (!body.url) {
      return NextResponse.json(
        { error: "Please paste a product URL." },
        { status: 400 }
      );
    }

    const safeUrl = await validateSafeExternalUrl(body.url);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    let html = "";
    try {
      const response = await fetch(safeUrl.toString(), {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "User-Agent": "BujjiCellularsCatalogImporter/1.0",
        },
      });
      if (!response.ok) {
        return NextResponse.json(
          {
            error: `Could not read metadata from URL (HTTP ${response.status}). Please enter product details manually.`,
          },
          { status: 422 }
        );
      }
      const text = await response.text();
      html = text.slice(0, 500_000); // Cap response parsing size
    } finally {
      clearTimeout(timeout);
    }

    const jsonLd = parseJsonLdProduct(html);
    const ogTitle =
      extractMetaContent(html, "og:title") ||
      html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
      "";
    const ogDesc =
      extractMetaContent(html, "og:description") ||
      extractMetaContent(html, "description");
    const ogImage = extractMetaContent(html, "og:image");

    const images = [
      ...(jsonLd?.images || []),
      ...(ogImage ? [ogImage] : []),
    ]
      .filter((u) => u.startsWith("https://") || u.startsWith("http://"))
      .slice(0, 5);

    if (!jsonLd?.name && !ogTitle) {
      return NextResponse.json(
        {
          error:
            "No structured product metadata (JSON-LD/OpenGraph) found on this URL. Please add the product manually.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      imported: {
        sourceUrl: safeUrl.toString(),
        name: jsonLd?.name || ogTitle,
        brand: jsonLd?.brand || "",
        model: jsonLd?.model || "",
        description: jsonLd?.description || ogDesc || "",
        suggestedPrice:
          jsonLd?.price && Number.isFinite(jsonLd.price)
            ? jsonLd.price
            : undefined,
        images,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
