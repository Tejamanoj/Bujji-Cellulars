import { PrismaClient } from "@prisma/client";
import { DEMO_CATALOG_PRODUCTS } from "../src/lib/catalog/demo-catalog-data";

const prisma = new PrismaClient();

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Repeatable, safe seed for 120 demo products (10 per existing merchandise category).
 * - Never overwrites existing real products.
 * - Uses unique `demo-*` slugs so re-running never creates duplicates.
 * - Marks `isDemo: true` (requires `20261226_demo_product_flag.sql` applied first).
 */
async function main() {
  const categories = await prisma.category.findMany({
    select: { id: true, slug: true },
  });
  const catMap = new Map(categories.map((c) => [c.slug, c.id]));

  let created = 0;
  let skipped = 0;

  for (const item of DEMO_CATALOG_PRODUCTS) {
    const categoryId = catMap.get(item.categorySlug);
    if (!categoryId) {
      console.warn(`Skipping ${item.slug}: category ${item.categorySlug} not found`);
      skipped += 1;
      continue;
    }

    const existing = await prisma.product.findUnique({
      where: { slug: item.slug },
      select: { id: true },
    });
    if (existing) {
      skipped += 1;
      continue;
    }

    const brand = await prisma.brand.upsert({
      where: { slug: slugify(item.brand) },
      update: {},
      create: { name: item.brand, slug: slugify(item.brand) },
      select: { id: true },
    });

    await prisma.product.create({
      data: {
        name: item.name,
        slug: item.slug,
        model: item.model,
        description: item.description,
        specifications: item.specifications,
        sellingPrice: item.sellingPrice,
        originalPrice: item.originalPrice,
        warrantyInfo: item.warrantyInfo,
        availabilityStatus: "IN_STOCK",
        isActive: true,
        isDemo: true,
        categoryId,
        brandId: brand.id,
        images: {
          create: {
            url: item.imageUrl,
            altText: `${item.name} (Sample Listing)`,
            sortOrder: 0,
          },
        },
        inventory: {
          create: {
            stockQuantity: item.stockQuantity,
            reservedQuantity: 0,
            lowStockThreshold: 2,
          },
        },
      },
    });
    created += 1;
  }

  console.log(`Demo catalog seed finished: created=${created}, skipped=${skipped}, total=${DEMO_CATALOG_PRODUCTS.length}`);
}

main()
  .catch((err) => {
    console.error("Demo seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
