"use client";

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
import { ScrollReveal } from "@/components/ui/MotionPrimitives";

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

export function CategoryGrid() {
  return (
    <section className="bg-[#F4F6FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
              Browse Department
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
              Shop by Category
            </h2>
          </div>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8]"
          >
            View all products
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </ScrollReveal>

        <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {STORE_CATEGORIES.map((category, idx) => {
            const Icon = ICON_MAP[category.iconName];
            return (
              <ScrollReveal key={category.slug} delay={Math.min(idx * 0.03, 0.2)}>
                <Link
                  href={`/shop?category=${category.slug}`}
                  className="group flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2563EB]/40 hover:shadow-md hover:shadow-[#111827]/5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4F6FA] text-[#2563EB] transition-colors group-hover:bg-[#2563EB] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-[#111827] group-hover:text-[#2563EB]">
                      {category.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {category.description}
                    </p>
                  </div>
                </Link>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
