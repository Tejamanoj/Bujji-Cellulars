export const phoneFormatError = "Enter a 10-digit Indian mobile number starting with 6–9.";
export const phoneConflict = "This mobile number is already registered. Please sign in or use another number.";

export function registrationPhone(value: string) {
  const digits = value.trim().replace(/[ ()-]/g, "");
  return /^(?:\+?91|0)?([6-9]\d{9})$/.exec(digits)?.[1] ?? "";
}
