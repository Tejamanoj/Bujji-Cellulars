import { phoneFormatError, registrationPhone } from "@/lib/registration-phone";
import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z.string().max(32, phoneFormatError).transform(registrationPhone).refine(Boolean, phoneFormatError),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(160).optional().default(""),
  iconName: z.string().trim().max(40).optional().default("Laptops"),
});

export const productInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  model: z.string().trim().min(1).max(80),
  brand: z.string().trim().min(1).max(80),
  categorySlug: z.string().trim().min(1),
  description: z.string().trim().min(10).max(3000),
  sellingPrice: z.coerce.number().positive(),
  originalPrice: z.coerce.number().positive().optional().nullable(),
  warrantyInfo: z.string().trim().min(2).max(200),
  stockQuantity: z.coerce.number().int().min(0),
  imageUrl: z.string().trim().min(1),
  extraImages: z.array(z.string().trim().min(1)).max(20).optional(),
  isActive: z.boolean().optional(),
  purchasePrice: z.number().nonnegative().nullable().optional(),
  specifications: z.record(z.string(), z.string()).default({}),
  variants: z
    .array(
      z.object({
        sku: z.string().trim().min(1),
        name: z.string().trim().min(1),
        colorName: z.string().trim().optional(),
        colorHex: z.string().trim().optional(),
        storageOrSpec: z.string().trim().optional(),
        priceOverride: z.coerce.number().positive().optional(),
        stockQuantity: z.coerce.number().int().min(0),
      })
    )
    .optional(),
  isFeatured: z.boolean().optional().default(false),
  isTrending: z.boolean().optional().default(false),
});

export const inventoryAdjustSchema = z.object({
  productId: z.string().min(1),
  delta: z.coerce.number().int().refine((n) => n !== 0, "Adjustment cannot be zero"),
  reason: z.string().trim().min(3).max(200),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
});

export const OFFICIAL_SOCIAL_DOMAINS: Record<
  "instagram" | "facebook" | "youtube",
  string[]
> = {
  instagram: ["instagram.com", "www.instagram.com"],
  facebook: ["facebook.com", "www.facebook.com", "fb.com", "www.fb.com"],
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com"],
};

export function validateOfficialSocialUrl(
  rawUrl: string | null | undefined,
  platform: "instagram" | "facebook" | "youtube"
): string | null {
  const value = (rawUrl || "").trim();
  if (!value) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Enter a valid HTTPS ${platform} URL.`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`${platform} URL must start with https://`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!OFFICIAL_SOCIAL_DOMAINS[platform].includes(host)) {
    throw new Error(`URL must be on an official ${platform} domain.`);
  }
  if (!parsed.pathname || parsed.pathname === "/") {
    throw new Error(`Enter your specific ${platform} profile or page URL.`);
  }
  return parsed.toString();
}

export function normalizeUpiReference(raw: string | null | undefined): string | null {
  const cleaned = (raw || "").trim().toUpperCase().replace(/\s+/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

export const checkoutOrderSchema = z.object({
  checkoutKey: z.string().uuid("Refresh checkout and try again."),
  expectedTotal: z.number().finite().nonnegative(),
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.string().trim().email().toLowerCase(),
  customerPhone: z.string().trim().min(10).max(16),
  fulfillmentType: z.enum(["HOME_DELIVERY", "STORE_PICKUP"]),
  paymentMethod: z.enum(["UPI_QR", "CASH_ON_DELIVERY"]).default("UPI_QR"),
  shippingAddress: z
    .object({
      addressLine1: z.string().trim().min(4),
      addressLine2: z.string().trim().optional(),
      city: z.string().trim().min(2),
      state: z.string().trim().min(2),
      postalCode: z.string().trim().min(5).max(10),
    })
    .optional(),
  couponCode: z.string().trim().optional(),
  upiReference: z.string().trim().max(60).optional().default(""),
  screenshotUrl: z.string().trim().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().optional(),
        variantId: z.string().optional(),
        customizationId: z.string().optional(),
        quantity: z.coerce.number().int().min(1).max(20),
      }).refine(i => Boolean(i.productId) !== Boolean(i.customizationId), "Invalid cart item.")
    )
    .min(1, "Your cart is empty"),
});

export const paymentProofSchema = z.object({
  screenshotUrl: z
    .string()
    .trim()
    .min(1, "Payment screenshot is required.")
    .refine(
      (u) => u.startsWith("/api/uploads/asset/") || u.startsWith("/api/uploads/payments/"),
      "Upload a valid private payment screenshot through the store uploader."
    ),
  upiReference: z
    .string()
    .trim()
    .max(60)
    .optional()
    .refine(
      (v) => !v || v.length >= 6,
      "If provided, UTR / reference must be at least 6 characters."
    ),
});

export const adminPaymentActionSchema = z.object({
  action: z.enum([
    "VERIFY",
    "UNDER_INVESTIGATION",
    "REJECT",
    "REFUND_REQUIRED",
    "REFUNDED",
    "CASH_COLLECTED",
  ]),
  notes: z.string().trim().max(500).optional().default(""),
  rejectionReason: z.string().trim().max(300).optional(),
  refundReason: z.string().trim().max(300).optional(),
  refundAmount: z.coerce.number().min(0).max(1_000_000).optional(),
  refundReference: z.string().trim().max(80).optional(),
});

export const repairBookingSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().min(10).max(16),
  customerEmail: z.string().trim().email().optional().or(z.literal("")),
  mobileBrand: z.string().trim().min(1).max(60),
  deviceModel: z.string().trim().min(1).max(80),
  repairCategory: z.enum([
    "DISPLAY_REPLACEMENT",
    "BATTERY_REPLACEMENT",
    "CHARGING_PORT_REPAIR",
    "SPEAKER_PROBLEMS",
    "CAMERA_PROBLEMS",
    "SOFTWARE_ISSUES",
    "WATER_DAMAGE",
    "OTHER_ISSUES",
  ]),
  issueDescription: z.string().trim().min(8).max(1500),
  preferredDate: z.string().trim().min(4),
  imageUrls: z.array(z.string().trim()).max(4).optional().default([]),
});

export const adminRepairUpdateSchema = z.object({
  status: z
    .enum([
      "BOOKING_RECEIVED",
      "DEVICE_RECEIVED",
      "DIAGNOSIS_IN_PROGRESS",
      "ESTIMATE_PROVIDED",
      "AWAITING_CUSTOMER_APPROVAL",
      "REPAIR_IN_PROGRESS",
      "READY_FOR_PICKUP",
      "COMPLETED",
      "CANCELLED",
    ])
    .optional(),
  diagnosisNotes: z.string().trim().max(1000).optional().nullable(),
  workPerformed: z.string().trim().max(1500).optional().nullable(),
  warrantyInfo: z.string().trim().max(400).optional().nullable(),
  rejectionReason: z.string().trim().max(500).optional().nullable(),
  expectedCompletionDate: z.string().trim().max(40).optional().nullable(),
  estimatedCost: z.coerce.number().min(0).optional().nullable(),
  partsCost: z.coerce.number().min(0).optional().nullable(),
  serviceCharge: z.coerce.number().min(0).optional().nullable(),
  extraCharge: z.coerce.number().min(0).optional().nullable(),
  discountAmount: z.coerce.number().min(0).optional().nullable(),
  finalCost: z.coerce.number().min(0).optional().nullable(),
  paymentRequested: z.boolean().optional(),
  paymentAction: z
    .enum(["REQUEST_PAYMENT", "VERIFY_ONLINE_UPI", "REJECT_ONLINE_UPI", "MARK_COLLECTED"])
    .optional(),
  paymentRejectionReason: z.string().trim().max(400).optional().nullable(),
  note: z.string().trim().max(300).optional(),
});

export const customizationCreateSchema = z.object({
  mobileBrand: z.string().trim().min(1).max(60),
  mobileModel: z.string().trim().min(1).max(80),
  coverType: z.enum(["Matte Hard Case", "MagSafe Clear", "Tempered Glass", "Armor Rugged"]),
  templateName: z.string().trim().max(60).optional(),
  backgroundHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
  customText: z.string().trim().max(40).optional(),
  textColorHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
  transformState: z.object({
    x: z.number(),
    y: z.number(),
    scale: z.number().min(0.3).max(3),
    rotation: z.number().min(-180).max(180).default(0),
  }),
  instructions: z.string().trim().max(300).optional(),
  uploadedImageUrl: z.string().trim().optional(),
  previewDataUrl: z.string().trim().optional(),
});
