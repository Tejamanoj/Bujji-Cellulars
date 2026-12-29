import Image from "next/image";
import { optimizeCloudinaryUrl } from "@/lib/utilities/cloudinary-url";
import Link from "next/link";
import {
  Battery,
  BatteryCharging,
  Cable,
  Cpu,
  Headphones,
  Refrigerator,
  Shield,
  Smartphone,
  Sparkles,
  Tv,
  Zap,
  Disc,
  ArrowUpRight,
} from "lucide-react";
import { STORE_CATEGORIES } from "@/lib/data/homepage";
import type { CategoryItem } from "@/types/store";

const ICON_MAP: Record<CategoryItem["iconName"], typeof Smartphone> = {
  Smartphone,
  Headphones,
  Cable,
  Earbuds: Disc,
  Chargers: BatteryCharging,
  Shield,
  Sparkles,
  Zap,
  Battery,
  Refrigerator,
  Tv,
  Laptops: Cpu,
};

export function CategoryGrid({
  categories,
}: {
  categories: { name: string; slug: string; count: number; image?: string; }[];
}) {
  return (
    <section aria-label="Shop by category" className="border-b border-blue-100 bg-white">
      <div className="bc-departments">
        {categories.map(({ name, slug, image, count }) => {
          const icon = STORE_CATEGORIES.find(c => c.slug === slug)?.iconName;
          const Icon = icon ? ICON_MAP[icon] : Cpu;
          return (
            <Link key={slug} href={`/shop?category=${encodeURIComponent(slug)}`} prefetch={false}>
              {image ? (
                <Image src={optimizeCloudinaryUrl(image, 180)} alt="" width={80} height={80} />
              ) : <Icon aria-hidden="true" />}
              <span>{name}<small>{count} {count === 1 ? "product" : "products"}</small></span>
            </Link>
          );
        })}
        <Link href="/shop"><ArrowUpRight aria-hidden="true" />View all</Link>
      </div>
    </section>
  );
}
