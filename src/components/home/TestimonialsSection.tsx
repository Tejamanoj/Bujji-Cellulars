import { Star } from "lucide-react";
import { CUSTOMER_TESTIMONIALS } from "@/lib/data/homepage";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";

export function TestimonialsSection() {
  return (
    <section className="bg-[#F4F6FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Customer Trust
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
            Loved by Thousands of Local Customers
          </h2>
        </ScrollReveal>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {CUSTOMER_TESTIMONIALS.map((item, idx) => (
            <ScrollReveal key={item.id} delay={idx * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: item.rating }).map((_, i) => (
                      <Star
                        key={i}
                        className="h-4 w-4 fill-amber-400 text-amber-400"
                      />
                    ))}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-[#111827]">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>

                <div className="mt-6 border-t border-[#E5E7EB] pt-4">
                  <p className="text-sm font-semibold text-[#111827]">
                    {item.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {item.location} &bull; {item.serviceOrProduct}
                  </p>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
