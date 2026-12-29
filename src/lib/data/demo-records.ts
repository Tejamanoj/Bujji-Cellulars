import { demoProducts } from "./demo-products";

// Keep demo inventory out of sales, reports and the public catalogue.
export const catalogFilter = {
  NOT: [...demoProducts, { isDemo: true }, { slug: { startsWith: "demo-" } }],
};
export function isDemoProduct(item: { slug: string; model: string; name: string; isDemo?: boolean }) {
  if (item.isDemo) return true;
  if (item.slug.startsWith("demo-")) return true;
  return demoProducts.some(p => item.slug === p.slug && item.model === p.model && item.name === p.name);
}

export const demoCustomer = { name: "Karthik Reddy", email: "customer@bujjicellulars.in" };
const identity = { customerEmail: demoCustomer.email, customerName: demoCustomer.name };
export const demoOrder = { ...identity, orderNumber: "BC-2026-1001" };
export const demoRepair = { ...identity, referenceNumber: "REP-2026-1001" };

const offers = [
  { code: "BUJJI1500", description: "Flat ₹1,500 off on Flagship orders ₹25,000+" },
  { code: "COVERFREE", description: "Flat ₹399 off on Cover & Accessory orders ₹999+" },
  { code: "POWER3200", description: "Save ₹3,200 on Inverter & Battery combos ₹18,000+" },
  { code: "WELCOME10", description: "10% off up to ₹1,000 on orders above ₹1,500" },
];
export function isDemoOffer(offer: { code: string; description: string | null }) {
  return offers.some(o => o.code === offer.code && o.description === offer.description);
}
