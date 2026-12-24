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
  eyebrow,
  title,
  subtitle,
  viewAllHref,
  viewAllLabel = "View all",
  products,
  surface = "white",
}: ProductShowcaseSectionProps) {
  return (
    <section
      className={
        surface === "muted"
          ? "bg-[#F4F6FA] py-16 sm:py-20"
          : "bg-white py-16 sm:py-20"
      }
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
              {eyebrow}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
              {title}
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">{subtitle}</p>
          </div>
          <Link
            href={viewAllHref}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]"
          >
            {viewAllLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </ScrollReveal>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
