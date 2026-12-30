import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { catalogFilter } from "@/lib/data/demo-records";

const origin = "https://bujjicellulars.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const products = await prisma.product.findMany({
    where: { isActive: true, ...catalogFilter },
    select: { slug: true },
    orderBy: { slug: "asc" },
  });

  return [
    ...["/", "/shop", "/repairs"].map(path => ({ url: origin + path })),
    ...products.filter(p => p.slug.trim() && !/^\.{1,2}$/.test(p.slug)).map(p => ({
      url: origin + "/products/" + encodeURIComponent(p.slug),
    })),
  ];
}
