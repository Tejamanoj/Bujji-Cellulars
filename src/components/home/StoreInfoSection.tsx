import { publicContact } from "@/lib/store-details";
import { cacheLife, cacheTag } from "next/cache";
import { Clock, MapPin, Phone, ShieldCheck } from "lucide-react";
import { ScrollReveal } from "@/components/ui/MotionPrimitives";
import { ButtonLink } from "@/components/ui/Button";
import { getStoreSettings } from "@/lib/data/store-service";

async function loadPublicStoreInfoSettings() {
  "use cache";
  cacheTag("store-settings");
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  return publicContact(await getStoreSettings());
}

export async function StoreInfoSection() {
  const settings = await loadPublicStoreInfoSettings();

  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="rounded-3xl border border-[#E5E7EB] bg-[#F4F6FA] p-8 sm:p-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
                Store Information
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
                Visit Bujji Cellulars In-Store or Shop Online
              </h2>
              <p className="text-sm leading-relaxed text-[#64748B]">
                Contact the shop for product availability and repair enquiries.
              </p>
              <div className="pt-2">
                <ButtonLink href="/shop" variant="primary" size="md">
                  Start Shopping
                </ButtonLink>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <MapPin className="h-5 w-5 text-[#2563EB]" />
                <h3 className="mt-3 text-sm font-semibold text-[#111827]">
                  Store Address
                </h3>
                <p className="mt-1 text-sm text-[#64748B]">
                  {settings.storeAddress || "Address coming soon."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <Clock className="h-5 w-5 text-[#2563EB]" />
                <h3 className="mt-3 text-sm font-semibold text-[#111827]">
                  Opening Hours
                </h3>
                <p className="mt-1 text-sm text-[#64748B]">
                  {settings.storePhone ? "Call before visiting to confirm opening hours." : "Opening hours coming soon."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <Phone className="h-5 w-5 text-[#2563EB]" />
                <h3 className="mt-3 text-sm font-semibold text-[#111827]">
                  Sales &amp; Repair Desk
                </h3>
                <p className="mt-1 text-sm text-[#64748B]">
                  {settings.storePhone}
                  {settings.storePhone && settings.storeEmail && <br />}
                  {settings.storeEmail}
                  {!settings.storePhone && !settings.storeEmail && "Contact details coming soon."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
                <h3 className="mt-3 text-sm font-semibold text-[#111827]">
                  Product support
                </h3>
                <p className="mt-1 text-sm text-[#64748B]">
                  Ask about warranty terms for your model.
                </p>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
