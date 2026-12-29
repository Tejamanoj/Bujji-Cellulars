import { CheckCircle2, ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";

const REPAIR_SERVICES = [
  "Display & Glass Replacement",
  "Battery Replacement",
  "Charging Port & Mic Repair",
  "Water Damage & Motherboard Care",
];

export function RepairServiceBanner() {
  return (
    <section className="bg-[#F4F6FA] py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-5 sm:p-10">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <Badge variant="blue">Device service</Badge>
              <h2 className="text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
                Need a repair?{" "}
                <span className="text-[#2563EB]">Start here.</span>
              </h2>
              <p className="max-w-2xl text-base leading-relaxed text-[#64748B]">
                Describe the issue and track updates in your account.
              </p>

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                {REPAIR_SERVICES.map((service) => (
                  <div
                    key={service}
                    className="flex items-center gap-2.5 text-sm font-medium text-[#111827]"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    {service}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <ButtonLink href="/repairs" size="lg">
                  Book a repair
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink href="/repairs#track" variant="outline" size="lg">
                  My repairs
                </ButtonLink>
              </div>
            </div>

            <div aria-hidden="true" className="hidden self-stretch rounded-2xl bg-[url('/bc-repair.webp')] bg-cover bg-center lg:col-span-5 lg:block" />
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
