import { publicContact } from "@/lib/store-details";
import Image from "next/image";
import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import {
  Mail,
  MapPin,
  Phone,
} from "lucide-react";
import { getStoreSettings } from "@/lib/data/store-service";

async function loadPublicFooterSettings() {
  "use cache";
  cacheTag("store-settings");
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const settings = await getStoreSettings();
  return { ...settings, ...publicContact(settings) };
}

const SHOP_LINKS = [
  { label: "Screen Protectors", href: "/shop?category=screen-protectors" },
  { label: "Batteries", href: "/shop?category=batteries" },
  { label: "Refrigerators", href: "/shop?category=refrigerators" },
  { label: "Smartphones", href: "/shop?category=smartphones" },
  { label: "Mobile Accessories", href: "/shop?category=mobile-accessories" },
  { label: "Back Covers", href: "/shop?category=back-covers" },
  { label: "Inverters", href: "/shop?category=inverters" },
  { label: "Smart TVs", href: "/shop?category=televisions" },
];

const SERVICE_LINKS = [
  { label: "Book Mobile Repair", href: "/repairs" },
  { label: "Track Repair Status", href: "/repairs#track" },
  { label: "My Orders", href: "/account" },
  { label: "Admin Portal", href: "/admin/login" },
];

export async function Footer() {
  const settings = await loadPublicFooterSettings();
  const cleanPhoneHref = `tel:${settings.storePhone.replace(/[^\d+]/g, "")}`;

  return (
    <footer id="store-contact" className="bg-[#04194e] text-white">
      <div className="mx-auto max-w-7xl px-4 pb-28 pt-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="relative h-10 w-10 overflow-hidden rounded-xl border border-white/20 bg-white shadow-xs">
                <Image
                  src="/images/bujji-logo.jpg"
                  alt="Bujji Cellulars Logo"
                  fill
                  sizes="40px"
                  className="object-contain p-0.5"
                />
              </div>
              <span className="text-lg font-bold tracking-tight text-white">
                Bujji <span className="text-blue-200">Cellulars</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-blue-100">
              Your trusted retail &amp; digital destination for genuine smartphones,
              accessories, expert device repairs, and home electronics.
            </p>
            <div className="flex items-center gap-2.5 pt-1">
              {settings.instagramEnabled && settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-blue-100 transition-colors hover:border-[#2563EB] hover:text-blue-200"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </a>
              )}
              {settings.facebookEnabled && settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-blue-100 transition-colors hover:border-[#2563EB] hover:text-blue-200"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                </a>
              )}
              {settings.youtubeEnabled && settings.youtubeUrl && (
                <a
                  href={settings.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-blue-100 transition-colors hover:border-[#2563EB] hover:text-blue-200"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
                    <path d="m10 15 5-3-5-3v6Z" />
                  </svg>
                </a>
              )}
            </div>
          </div>

          {/* Shop Links */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-white">
              Shop Categories
            </h3>
            <ul className="space-y-2.5">
              {SHOP_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-blue-100 transition-colors hover:text-blue-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services & Account */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-white">
              Services &amp; Support
            </h3>
            <ul className="space-y-2.5">
              {SERVICE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-blue-100 transition-colors hover:text-blue-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact Details */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-white">
              Visit &amp; Contact
            </h3>
            <ul className="space-y-3 text-sm text-blue-100">
              {settings.storeAddress && <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />{settings.storeAddress}
              </li>}
              {settings.storePhone && <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0" />
                <a href={cleanPhoneHref} className="hover:text-white">{settings.storePhone}</a>
              </li>}
              {settings.storeEmail && <li className="flex items-center gap-2.5 break-all">
                <Mail className="h-4 w-4 shrink-0" />
                <a href={`mailto:${settings.storeEmail}`} className="hover:text-white">{settings.storeEmail}</a>
              </li>}
              {!settings.storeAddress && !settings.storePhone && !settings.storeEmail &&
                <li>Contact details coming soon.</li>}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-white/20 pt-6 text-xs text-blue-100 sm:flex-row">
          <p>&copy; 2026 Bujji Cellulars. All rights reserved.</p>
          <p>Mobile sales &amp; repairs</p>
        </div>
      </div>
    </footer>
  );
}
