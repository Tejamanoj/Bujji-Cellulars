"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, Truck, Wrench } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EASE_SMOOTH } from "@/components/ui/MotionPrimitives";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_SMOOTH }}
            className="lg:col-span-6 space-y-6"
          >
            <Badge variant="blue">Official Multi-Brand Electronics Store</Badge>

            <h1 className="text-4xl font-bold tracking-tight text-[#111827] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Next-Gen Mobiles,{" "}
              <span className="text-[#2563EB]">Smart Tech</span> &amp; Expert Care.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Shop flagship smartphones, genuine accessories, 4K Smart TVs, and
              home power backups — or book doorstep mobile repairs in minutes.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <ButtonLink href="/shop?category=smartphones" size="lg">
                Shop Smartphones
                <ArrowRight className="h-4 w-4" />
              </ButtonLink>
              <ButtonLink href="/repairs" variant="outline" size="lg">
                Book a Repair
              </ButtonLink>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-[#E5E7EB] pt-6">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#2563EB]" />
                <span className="text-xs font-medium text-[#111827] sm:text-sm">
                  100% Genuine Warranty
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 shrink-0 text-[#2563EB]" />
                <span className="text-xs font-medium text-[#111827] sm:text-sm">
                  Fast Delivery &amp; Pickup
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Wrench className="h-5 w-5 shrink-0 text-[#2563EB]" />
                <span className="text-xs font-medium text-[#111827] sm:text-sm">
                  Same-Day Repairs
                </span>
              </div>
            </div>
          </motion.div>

          {/* Right Product Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.08, ease: EASE_SMOOTH }}
            className="lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 sm:p-10">
              <div className="relative aspect-[4/3] w-full">
                <Image
                  src="/images/hero-smartphone.jpg"
                  alt="Flagship 5G Titanium Smartphone at Bujji Cellulars"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-contain"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white/95 p-4 backdrop-blur-xs">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">
                    Featured Flagship
                  </p>
                  <p className="text-base font-semibold text-[#111827]">
                    iPhone 16 Pro &amp; Galaxy S25 Ultra
                  </p>
                </div>
                <ButtonLink
                  href="/shop?category=smartphones"
                  variant="secondary"
                  size="sm"
                >
                  Explore Series
                  <ArrowRight className="h-3.5 w-3.5" />
                </ButtonLink>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
