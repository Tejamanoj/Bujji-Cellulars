import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { storeRemoteProductImage } from "@/lib/security/uploads";
import { DEMO_CATALOG_PRODUCTS } from "@/lib/catalog/demo-catalog-data";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export interface OnlineImageCandidate {
  url: string;
  thumbUrl: string;
  title: string;
  source: string;
  license: string;
}

async function searchGoogleCse(query: string): Promise<OnlineImageCandidate[]> {
  const key = process.env.GOOGLE_SEARCH_API_KEY;
  const cx = process.env.GOOGLE_SEARCH_CX;
  if (!key || !cx) return [];

  const params = new URLSearchParams({
    key,
    cx,
    q: `${query} official product`,
    searchType: "image",
    num: "6",
    safe: "active",
    imgType: "photo",
  });
  const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    items?: Array<{
      link?: string;
      title?: string;
      displayLink?: string;
      image?: { thumbnailLink?: string };
    }>;
  };
  return (data.items || [])
    .filter((i) => typeof i.link === "string" && i.link.startsWith("https://"))
    .slice(0, 6)
    .map((i) => ({
      url: i.link!,
      thumbUrl: i.image?.thumbnailLink || i.link!,
      title: i.title || query,
      source: i.displayLink || "Google Image Search",
      license: "Verify seller/manufacturer usage rights",
    }));
}

async function searchSerper(query: string): Promise<OnlineImageCandidate[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) return [];
  const res = await fetch("https://google.serper.dev/images", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: `${query} official product`, num: 6 }),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    images?: Array<{
      imageUrl?: string;
      thumbnailUrl?: string;
      title?: string;
      domain?: string;
    }>;
  };
  return (data.images || [])
    .filter((i) => typeof i.imageUrl === "string" && i.imageUrl.startsWith("https://"))
    .slice(0, 6)
    .map((i) => ({
      url: i.imageUrl!,
      thumbUrl: i.thumbnailUrl || i.imageUrl!,
      title: i.title || query,
      source: i.domain || "Web Search",
      license: "Verify seller/manufacturer usage rights",
    }));
}

async function searchWikimediaCommons(query: string): Promise<OnlineImageCandidate[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: "6",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "640",
    format: "json",
    origin: "*",
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: { "User-Agent": "BujjiCellularsCatalog/1.0" },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            extmetadata?: { LicenseShortName?: { value?: string } };
          }>;
        }
      >;
    };
  };
  const pages = Object.values(data.query?.pages || {});
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0];
      if (!info?.url || !info.url.startsWith("https://")) return null;
      return {
        url: info.url,
        thumbUrl: info.thumburl || info.url,
        title: (p.title || query).replace(/^File:/, ""),
        source: "Wikimedia Commons",
        license: info.extmetadata?.LicenseShortName?.value || "Open / Creative Commons",
      };
    })
    .filter((x): x is OnlineImageCandidate => Boolean(x))
    .slice(0, 6);
}

function searchOfficialCatalogAssets(query: string): OnlineImageCandidate[] {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];
  return DEMO_CATALOG_PRODUCTS.filter((item) => {
    if (!item.imageUrl.startsWith("https://")) return false;
    const hay = `${item.brand} ${item.name} ${item.model}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  })
    .slice(0, 4)
    .map((item) => ({
      url: item.imageUrl,
      thumbUrl: item.imageUrl,
      title: item.name,
      source: `${item.brand} Official CDN`,
      license: "Official manufacturer CDN",
    }));
}

export async function GET(req: Request) {
  try {
    await requireStaff();
    const ip = getClientIp(req);
    const limit = checkRateLimit(`img-search:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many image searches. Please wait a moment." },
        { status: 429, headers: NO_STORE }
      );
    }

    const { searchParams } = new URL(req.url);
    const brand = (searchParams.get("brand") || "").trim();
    const q = (searchParams.get("q") || "").trim();
    const combined = [brand, q].filter(Boolean).join(" ").trim();
    if (combined.length < 3) {
      return NextResponse.json({ images: [], provider: "none" }, { headers: NO_STORE });
    }

    // 1. Official CDN matches already verified in catalog
    const official = searchOfficialCatalogAssets(combined);

    // 2. Configured Web Image Search API (Google CSE or Serper)
    let webResults: OnlineImageCandidate[] = [];
    let provider = "wikimedia";
    if (process.env.GOOGLE_SEARCH_API_KEY && process.env.GOOGLE_SEARCH_CX) {
      webResults = await searchGoogleCse(combined).catch(() => []);
      provider = "google_cse";
    } else if (process.env.SERPER_API_KEY) {
      webResults = await searchSerper(combined).catch(() => []);
      provider = "serper";
    }

    // 3. Free keyless Wikimedia Commons fallback
    if (webResults.length === 0) {
      webResults = await searchWikimediaCommons(combined).catch(() => []);
      provider = webResults.length > 0 ? "wikimedia" : provider;
    }

    const dedup = new Map<string, OnlineImageCandidate>();
    for (const item of [...official, ...webResults]) {
      if (!dedup.has(item.url)) dedup.set(item.url, item);
    }

    return NextResponse.json(
      {
        images: Array.from(dedup.values()).slice(0, 6),
        provider,
        searchApiConfigured: Boolean(
          (process.env.GOOGLE_SEARCH_API_KEY && process.env.GOOGLE_SEARCH_CX) ||
            process.env.SERPER_API_KEY
        ),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

const saveSchema = z.object({
  url: z.string().url().max(1000),
});

export async function POST(req: Request) {
  try {
    await requireStaff();
    const ip = getClientIp(req);
    const limit = checkRateLimit(`img-save:${ip}`, 25, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many image saves. Please wait a moment." },
        { status: 429, headers: NO_STORE }
      );
    }

    const { url } = saveSchema.parse(await req.json());
    const stored = await storeRemoteProductImage(url);
    return NextResponse.json(stored, { status: 201, headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
