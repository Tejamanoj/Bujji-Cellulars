"use client";

import Link from "next/link";
import { ArrowRight, Tag } from "lucide-react";
import { LATEST_OFFERS } from "@/lib/data/homepage";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";

export function LatestOffers() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Exclusive Deals
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
            Latest Offers
          </h2>
        </ScrollReveal>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {LATEST_OFFERS.map((offer, idx) => (
            <ScrollReveal key={offer.id} delay={idx * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 transition-colors hover:border-[#2563EB]/40">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="blue">{offer.discountLabel}</Badge>
                    <span className="text-xs font-medium text-[#64748B]">
                      {offer.validUntil}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#111827]">
                    {offer.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {offer.subtitle}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#E5E7EB] pt-4">
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#2563EB]/40 bg-white px-2.5 py-1 text-xs font-semibold tracking-wider text-[#2563EB]">
                    <Tag className="h-3.5 w-3.5" />
                    {offer.code}
                  </div>
                  <Link
                    href={offer.href}
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#111827] hover:text-[#2563EB]"
                  >
                    Claim offer
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
