import { CheckCircle2, Wrench, ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";

const REPAIR_SERVICES = [
  "Display & Glass Replacement",
  "Original Battery Replacement",
  "Charging Port & Mic Repair",
  "Water Damage & Motherboard Care",
];

export function RepairServiceBanner() {
  return (
    <section className="bg-[#F4F6FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-8 sm:p-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <Badge variant="blue">Certified Mobile Lab</Badge>
              <h2 className="text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
                Cracked Screen or Weak Battery?{" "}
                <span className="text-[#2563EB]">Repaired Today.</span>
              </h2>
              <p className="max-w-2xl text-base leading-relaxed text-[#64748B]">
                Book a repair online in under 60 seconds. Get upfront
                diagnosis estimates, live repair tracking from bench to pickup,
                and genuine-grade replacement parts with service warranty.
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
                  Book Mobile Repair
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink href="/repairs#track" variant="outline" size="lg">
                  Track Existing Repair
                </ButtonLink>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA] p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      8-Stage Live Repair Tracking
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Transparent updates at every step
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  {[
                    { step: "01", label: "Booking & Device Received", active: true },
                    { step: "02", label: "Diagnosis & Cost Estimate", active: true },
                    { step: "03", label: "Customer Approval & Repair", active: true },
                    { step: "04", label: "Quality Check & Ready for Pickup", active: false },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-semibold text-[#2563EB]">
                          {item.step}
                        </span>
                        <span className="text-sm font-medium text-[#111827]">
                          {item.label}
                        </span>
                      </div>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.active ? "bg-[#2563EB]" : "bg-[#E5E7EB]"
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
