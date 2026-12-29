import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ProductSummary } from "@/types/store";
import { ProductCard } from "@/components/products/ProductCard";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";

interface ProductShowcaseSectionProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  viewAllHref: string;
  viewAllLabel?: string;
  products: ProductSummary[];
  surface?: "white" | "muted";
}

export function ProductShowcaseSection({
  title,
  viewAllHref,
  viewAllLabel = "View all",
  products,
  surface = "white",
}: ProductShowcaseSectionProps) {
  return (
    <section
      className={
        surface === "muted"
          ? "bg-[#F4F6FA] py-5 sm:py-6"
          : "bg-white py-5 sm:py-6"
      }
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight text-[#071d54] sm:text-2xl">{title}</h2>
          <Link
            href={viewAllHref}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]"
          >
            {viewAllLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </ScrollReveal>

        <div className="bc-shelf" data-size={products.length}>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
