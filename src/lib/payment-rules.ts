export const paymentWindowMinutes = 10;
export const paymentWindowMs = paymentWindowMinutes * 60_000;

export function codProblem(total: number, limit: number, locations: string | null | undefined,
  address?: { postalCode?: string; city?: string }) {
  if (Math.round(total * 100) > Math.round(limit * 100)) {
    return `Cash on delivery is limited to ₹${limit.toLocaleString("en-IN")}, including fees.`;
  }
  if (!address) return "";
  if (!locations?.trim()) return "Cash on delivery is unavailable for home delivery. Choose store pickup or another payment method.";
  const pin = address.postalCode?.trim();
  const city = address.city?.trim().toLowerCase();
  if (!pin || !city || !locations.split(/[,\n]+/).some(v => [pin, city].includes(v.trim().toLowerCase()))) {
    return "Cash on delivery is unavailable for this location. Choose store pickup or another payment method.";
  }
  return "";
}

export function discountProblem(subtotal: number, discount: number) {
  if (!Number.isFinite(discount) || discount < 0 || discount > 500000 ||
      Math.abs(discount * 100 - Math.round(discount * 100)) > 0.000001)
    return "Enter a discount from ₹0 to ₹5,00,000 with at most two decimal places.";
  return Math.round(discount * 100) > Math.round(subtotal * 100)
    ? "Discount cannot exceed the bill subtotal." : "";
}
