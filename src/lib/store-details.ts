// Suppress the original example settings without editing stored records.
export function merchantUpi(value?: string | null) {
  const id = value?.trim() ?? "";
  return id.toLowerCase() === "bujjicellulars@upi" ? "" : id;
}

export function publicContact(s: {storeAddress: string; storePhone: string; storeEmail: string}) {
  const address = (s.storeAddress ?? "").trim();
  const phone = (s.storePhone ?? "").trim();
  const email = (s.storeEmail ?? "").trim();
  return {
    storeAddress: address === "Shop 12, Main Road, Electronic Plaza, Hyderabad, Telangana 500001" ? "" : address,
    storePhone: phone.replace(/\D/g, "") === "919876543210" ? "" : phone,
    storeEmail: email.toLowerCase() === "support@bujjicellulars.in" ? "" : email,
  };
}
