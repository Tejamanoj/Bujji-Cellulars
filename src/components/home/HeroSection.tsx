import Image from "next/image";
import { ArrowRight, ShieldCheck, Truck, Wrench } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-6 lg:gap-12 lg:grid-cols-12">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-6">
            <Badge variant="blue">Bujji Cellulars</Badge>

            <h1 className="text-3xl font-bold tracking-tight text-[#111827] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Mobiles, accessories{" "}
              <span className="text-[#2563EB]">&amp; repairs</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Browse the shop or book a mobile repair online.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <ButtonLink href="/shop" size="lg">
                Browse products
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
                  Product details
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 shrink-0 text-[#2563EB]" />
                <span className="text-xs font-medium text-[#111827] sm:text-sm">
                  Store pickup
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Wrench className="h-5 w-5 shrink-0 text-[#2563EB]" />
                <span className="text-xs font-medium text-[#111827] sm:text-sm">
                  Repair tracking
                </span>
              </div>
            </div>
          </div>

          {/* Right Product Visual */}
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-3 sm:p-8">
              <div className="relative aspect-[16/9] sm:aspect-[4/3] w-full">
                <Image
                  src="/images/hero-smartphone.jpg"
                  alt="Smartphone"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-contain motion-safe:transition-transform motion-safe:duration-500 motion-safe:hover:scale-105"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white/95 p-4 backdrop-blur-xs">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB]">
                    Mobile service
                  </p>
                  <p className="text-base font-semibold text-[#111827]">
                    Check your repair status
                  </p>
                </div>
                <ButtonLink href="/account" variant="secondary" size="sm">
                  My repairs
                  <ArrowRight className="h-3.5 w-3.5" />
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
