import { samsungModel, samsungDetails } from "@/lib/catalog/samsung-phone";
import { iphoneDetails, iphoneSpecsUrl } from "@/lib/catalog/apple-iphone";
import { extractSpecs } from "@/lib/catalog/import-specs";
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
  raw: Record<string, unknown>;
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

      for (const entry of candidates) {
        const node = entry?.mainEntity && typeof entry.mainEntity === "object" ? entry.mainEntity as Record<string,unknown> : entry;
        if (!node || typeof node !== "object") continue;
        const type = node["@type"];
        const isProduct =
          type === "Product" || type === "ProductGroup" || type === "https://schema.org/Product" ||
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
        const offer = Array.isArray(offers) ? offers[0] : offers;
        const currency = (offer as { priceCurrency?: string } | undefined)?.priceCurrency;
        const rawPrice = currency && String(currency).toUpperCase() !== "INR" ? undefined : offer?.price;

        return {
          raw: node,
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
          price: rawPrice ? Number(String(rawPrice).replace(/[₹,]/g, "")) : undefined,
        };
      }
    } catch {
      // Skip malformed JSON-LD block
    }
  }
  return null;
}

async function readPage(url: URL, timeoutMs: number) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    let html = "";
    try {
      const request = (target:URL) => fetch(target.href, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "User-Agent": "BujjiCellularsCatalogImporter/1.0",
        },
      });
      let response = await request(url);
      for (let n=0;n<2 && [301,302,303,307,308].includes(response.status);n++) {
        const location = response.headers.get("location");
        if (!location) break;
        await response.body?.cancel();
        const next = new URL(location,url);
        if (next.origin !== url.origin || next.username || next.password) {
          throw new Error("Please paste the final product URL after the site redirects.");
        }
        url = await validateSafeExternalUrl(next.href);
        response = await request(url);
      }
      if (!response.ok) {
        throw new Error(`Could not read the product page (HTTP ${response.status}). Paste the specifications manually.`);
      }
      // Manufacturer spec tables often appear far below the product header.
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Empty product page.");
      const decoder = new TextDecoder();
      let remaining = 2_000_000;
      try {
        while (remaining > 0) {
          const {done,value} = await reader.read();
          if (done) break;
          const part = value.subarray(0, remaining);
          html += decoder.decode(part,{stream:true});
          remaining -= part.length;
        }
        html += decoder.decode();
      } finally {
        await reader.cancel().catch(() => {});
      }
    } finally {
      clearTimeout(timeout);
    }

    return html;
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

    const body = (await req.json()) as { url?: string; categorySlug?: string };
    const category = typeof body.categorySlug === "string" ? body.categorySlug : "smartphones";
    if (!body.url) {
      return NextResponse.json(
        { error: "Please paste a product URL." },
        { status: 400 }
      );
    }

    const safeUrl = await validateSafeExternalUrl(body.url);

    const samsung=samsungModel(safeUrl);
    const flip=samsung?.slug==="galaxy-z-flip8";
    const appleUrl = iphoneSpecsUrl(safeUrl);
    const directSpecs = appleUrl && /\/specs\/?$/i.test(safeUrl.pathname);
    const baseModel = appleUrl?.pathname.match(/^\/in\/iphone-(16|17|duo)\/specs\/$/)?.[1];
    const appleName = baseModel === "duo" ? "iPhone Duo" : baseModel ? "iPhone " + baseModel : undefined;
    const secondary = samsung && safeUrl.pathname!==samsung.url.pathname ? samsung.url :
      appleUrl && !directSpecs ? appleUrl : undefined;
    const [html, extra] = await Promise.all([
      readPage(safeUrl, appleName || flip ? 4200 : 7000).catch(error=>{
        if (!appleName && !flip) throw error;
        return "";
      }),
      secondary ? readPage(secondary, 4200).catch(() => "") : Promise.resolve(""),
    ]);
    const apple = appleUrl ? iphoneDetails(appleUrl, directSpecs ? html : extra) : undefined;
    const galaxy = samsung ? samsungDetails(samsung.slug,html,extra) : undefined;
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

    if (!flip && !appleName && !jsonLd?.name && !ogTitle) {
      return NextResponse.json(
        {
          error:
            "No structured product metadata (JSON-LD/OpenGraph) found on this URL. Please add the product manually.",
        },
        { status: 422 }
      );
    }

    const specifications = flip && galaxy ? galaxy.values : apple
      ? apple.values
      : extractSpecs(html, category, jsonLd?.raw, ogDesc || ogTitle);
    if (galaxy && !flip) {
      Object.assign(specifications,extractSpecs(extra,category),galaxy.values);
      if (galaxy.storage.length>1) delete specifications.Storage;
    }
    // Only follow an explicit specs link for this exact product on the same origin.
    let linkedSpecs:string|undefined;
    if (!apple && !samsung && safeUrl.pathname.length > 1 && Object.keys(specifications).length < 6) {
      const prefix = safeUrl.pathname.replace(/\/$/,"") + "/";
      for (const link of html.matchAll(/<a\b[^>]{0,800}?\shref=["']([^"']{1,1024})["']/gi)) {
        let next:URL;
        try { next = new URL(link[1],safeUrl); } catch { continue; }
        if (next.origin !== safeUrl.origin || next.username || next.password ||
            !next.pathname.startsWith(prefix) || !/^(?:specs|specifications|tech-specs)\/?$/i.test(next.pathname.slice(prefix.length))) continue;
        try {
          const details = await readPage(await validateSafeExternalUrl(next.href),3000);
          const fields = extractSpecs(details,category);
          if (Object.keys(fields).length) {
            Object.assign(specifications,{...fields,...specifications});
            linkedSpecs=next.href;
          }
        } catch { /* Keep the original page's fields. */ }
        break;
      }
    }
    const variants=galaxy ?? apple;
    if (variants?.storage.length === 1) specifications.Storage = variants.storage[0];
    if (apple?.colours.length === 1) specifications.Colour = apple.colours[0];
    return NextResponse.json({
      imported: {
        specifications,
        options: variants ? { Storage: variants.storage, Colour: variants.colours } : undefined,
        specsUrl: samsung?.url.href ?? appleUrl?.href,
        referenceUsed: variants?.referenceUsed,
        sourceUrl: linkedSpecs || safeUrl.toString(),
        name: flip ? "Galaxy Z Flip8" : appleName || jsonLd?.name || ogTitle,
        brand: samsung ? "Samsung" : apple ? "Apple" : jsonLd?.brand || "",
        model: flip ? "Galaxy Z Flip8" : appleName || jsonLd?.model || "",
        description: (jsonLd?.description || ogDesc || "").replace(/<[^>]*>/g, " ").trim().slice(0, 3000),
        suggestedPrice:
          jsonLd?.price && Number.isFinite(jsonLd.price)
            && jsonLd.price > 0 ? jsonLd.price
            : undefined,
        images,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
