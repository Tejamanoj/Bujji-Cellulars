"use client";

import { useId, useState } from "react";
import { z } from "zod";

const email = z.string().email();
export const phoneDigits = (value: string) => value.replace(/[ ()-]/g, "").replace(/^\+91/, "");
export const contactErrors = (name: string, phone: string, mail?: string) => ({
  fullName: name.trim().length >= 2 && name.trim().length <= 80 && /\p{L}/u.test(name)
    ? "" : "Enter your name using 2–80 characters.",
  phone: /^[6-9]\d{9}$/.test(phoneDigits(phone)) ? "" : "Enter a 10-digit Indian mobile number starting with 6–9.",
  email: mail === undefined || email.safeParse(mail.trim()).success ? "" : "Enter a valid email, such as name@example.com.",
});
export function addressErrors(a: { addressLine1: string; addressLine2: string | null; city: string; state: string; postalCode: string }) {
  return {
    addressLine1: a.addressLine1.trim().length >= 4 && a.addressLine1.trim().length <= 200 ? "" : "Enter your house number and street (4–200 characters).",
    addressLine2: (a.addressLine2?.length ?? 0) > 200 ? "Use at most 200 characters." : "",
    postalCode: /^[1-9]\d{5}$/.test(a.postalCode) ? "" : "Enter a six-digit PIN that starts with 1–9.",
    city: a.city.trim().length >= 2 && /\p{L}/u.test(a.city) ? "" : "Enter your village, town or city.",
    state: a.state.trim().length >= 2 && /\p{L}/u.test(a.state) ? "" : "Enter your state or union territory.",
  };
}

export function useFieldChecks(errors: Record<string, string>) {
  const prefix = useId();
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  function props(key: string) {
    return {
      "data-check": prefix + key,
      "aria-invalid": !!(seen[key] && errors[key]),
      "aria-describedby": seen[key] && errors[key] ? prefix + key : undefined,
      onBlur: () => setSeen(old => ({ ...old, [key]: true })),
    };
  }
  function note(key: string) {
    return seen[key] && errors[key] ? (
      <span role="alert" id={prefix + key} className="mt-1 block text-xs font-medium text-red-700">{errors[key]}</span>
    ) : null;
  }
  function validate() {
    const invalid = Object.keys(errors).filter(key => errors[key]);
    if (!invalid.length) return true;
    setSeen(Object.fromEntries(invalid.map(key => [key, true])));
    document.querySelector<HTMLElement>('[data-check="' + prefix + invalid[0] + '"]')?.focus();
    return false;
  }
  return { props, note, validate, reset: () => setSeen({}) };
}
