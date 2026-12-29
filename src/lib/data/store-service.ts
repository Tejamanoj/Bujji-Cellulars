import { merchantUpi, publicContact } from "@/lib/store-details";
import { codProblem, paymentWindowMinutes, paymentWindowMs } from "@/lib/payment-rules";
import { catalogFilter, demoCustomer, demoOrder, demoRepair, isDemoProduct } from "./demo-records";
import { checkoutId, holdVariant, releaseVariant } from "./checkout-guards";
import crypto from "crypto";
import {
  FulfillmentType,
  InventoryTransactionType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RepairCategory,
  RepairStatus,
  RoleType,
  CustomizationStatus,
} from "@prisma/client";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { phoneConflict, phoneFormatError, registrationPhone } from "@/lib/registration-phone";
import { HttpError } from "@/lib/api-helpers";
import { mutateLocalStore, readLocalStore } from "@/lib/data/local-store";
import { normalizeUpiReference } from "@/lib/validations/schemas";
import { notifyCustomer } from "@/lib/notifications/customer";
import { emitAdminNotification } from "@/lib/notifications/admin-notify";
import type {
  AuditLogRecord,
  CategoryRecord,
  CustomizationRecord,
  InventoryTransactionRecord,
  OrderRecord,
  PaymentHistoryEntry,
  ProductRecord,
  RepairBookingRecord,
  RepairPaymentKind,
  RepairPaymentMethod,
  StoreSettingsRecord,
  UserSummaryRecord,
} from "@/types/domain";

const CUSTOM_COVER_PRICES: Record<string, number> = {
  "Matte Hard Case": 499,
  "MagSafe Clear": 599,
  "Tempered Glass": 649,
  "Armor Rugged": 699,
};

const CATALOG_TTL_MS = 30_000;
let cachedProducts: { data: ProductRecord[]; ts: number } | null = null;
let cachedCategories: { data: CategoryRecord[]; ts: number } | null = null;
let cachedSettings: { data: StoreSettingsRecord; ts: number } | null = null;
let pendingProductsPromise: Promise<ProductRecord[]> | null = null;
let pendingCategoriesPromise: Promise<CategoryRecord[]> | null = null;
let pendingSettingsPromise: Promise<StoreSettingsRecord> | null = null;
let lastExpirySweepTs = -Infinity;

export function invalidateCatalogCache() {
  cachedProducts = null;
  cachedCategories = null;
  cachedSettings = null;
  pendingProductsPromise = null;
  pendingCategoriesPromise = null;
  pendingSettingsPromise = null;
}

/**
 * Atomically releases reserved stock for stale PENDING_PAYMENT orders.
 * Uses conditional updateMany so concurrent invocations cannot double-release stock.
 */
export async function releaseExpiredReservations(
  maxAgeMinutes = paymentWindowMinutes,
  actorId?: string
): Promise<number> {
  if (!(await isDatabaseAvailable())) {
    return 0;
  }

  const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);
  const releasedCount = await prisma.$transaction(
    async (tx) => {
      const stale = await tx.order.findMany({
        where: {
          status: OrderStatus.PENDING_PAYMENT,
          stockDeducted: false,
          createdAt: { lte: cutoff },
          payment: {
            method: PaymentMethod.UPI_QR,
            status: PaymentStatus.AWAITING_PAYMENT,
            screenshotUrl: null,
          },
        },
        include: { items: true },
        take: 50,
      });

      let released = 0;
      for (const order of stale) {
        const transitioned = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PENDING_PAYMENT,
            stockDeducted: false,
            payment: {
              method: PaymentMethod.UPI_QR,
              status: PaymentStatus.AWAITING_PAYMENT,
              screenshotUrl: null,
            },
          },
          data: {
            status: OrderStatus.CANCELLED,
            cancellationReason: `Reservation expired after ${maxAgeMinutes} minutes without payment proof`,
          },
        });
        if (transitioned.count === 0) continue;

        for (const item of order.items) {
          if (!item.productId) continue;
          await releaseVariant(tx, item);
          await tx.$executeRaw`
            UPDATE "Inventory"
            SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${item.quantity}),
                "updatedAt" = NOW()
            WHERE "productId" = ${item.productId}
          `;
        }

        if (actorId) {
          await tx.auditLog.create({
            data: {
              actorId,
              action: "RESERVATION_EXPIRED_RELEASED",
              entityType: "Order",
              entityId: order.id,
              details: { orderNumber: order.orderNumber, maxAgeMinutes },
            },
          });
        }
        released += 1;
      }

      return released;
    },
    { maxWait: 10_000, timeout: 15_000 }
  );

  if (releasedCount > 0) {
    invalidateCatalogCache();
  }

  // Flag submitted payment claims that have waited > 48h without admin action so
  // inventory is never silently forgotten while preserving potential payment proof.
  const staleClaimCutoff = new Date(Date.now() - 48 * 60 * 60_000);
  const staleClaims = await prisma.payment.findMany({
    where: {
      method: PaymentMethod.UPI_QR,
      status: PaymentStatus.PENDING_VERIFICATION,
      submittedAt: { lt: staleClaimCutoff },
    },
    select: { id: true, orderId: true },
    take: 25,
  });
  for (const claim of staleClaims) {
    await prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action: "STALE_PAYMENT_CLAIM_NEEDS_REVIEW",
        entityType: "Order",
        entityId: claim.orderId,
        details: { paymentId: claim.id, ageHours: 48 },
      },
    });
  }

  // Retention policy: prune old admin notifications (>60d) and expired sessions (>7d)
  // to keep Neon Free storage lean. Non-blocking so cleanup errors never abort.
  try {
    const notifCutoff = new Date(Date.now() - 60 * 24 * 60 * 60_000);
    const sessionCutoff = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    await Promise.all([
      prisma.adminNotification.deleteMany({
        where: { createdAt: { lt: notifCutoff } },
      }),
      prisma.adminSession.deleteMany({
        where: { expiresAt: { lt: sessionCutoff } },
      }),
    ]);
  } catch {
    // Ignore if tables are not yet migrated
  }

  return releasedCount;
}

/**
 * Throttled automatic sweep invoked during checkout & inventory operations
 * (runs at most once per 60 seconds per warm serverless instance).
 */
export async function maybeReleaseExpiredReservations(maxAgeMinutes = paymentWindowMinutes): Promise<void> {
  const now = performance.now();
  if (now - lastExpirySweepTs < 60_000) return;
  lastExpirySweepTs = now;
  try {
    await releaseExpiredReservations(maxAgeMinutes);
  } catch {
    // Non-blocking background cleanup; never fail checkout/inventory read if sweep errors
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function computeAvailability(
  stock: number,
  threshold: number
): "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" {
  if (stock <= 0) return "OUT_OF_STOCK";
  if (stock <= threshold) return "LOW_STOCK";
  return "IN_STOCK";
}

function mapPrismaProduct(p: {
  isDemo?: boolean;
  id: string;
  name: string;
  slug: string;
  model: string;
  description: string;
  specifications: unknown;
  sellingPrice: { toString(): string };
  originalPrice: { toString(): string } | null;
  warrantyInfo: string;
  isFeatured: boolean;
  isTrending: boolean;
  isActive: boolean;
  brand: { name: string; slug: string };
  category: { name: string; slug: string };
  images: { id: string; url: string; altText: string | null }[];
  variants: {
    id: string;
    sku: string;
    name: string;
    colorName: string | null;
    colorHex: string | null;
    storageOrSpec: string | null;
    priceOverride: { toString(): string } | null;
    stockQuantity: number;
  }[];
  inventory: { stockQuantity: number; lowStockThreshold: number } | null;
  reviews: {
    id: string;
    author: string;
    rating: number;
    title: string | null;
    comment: string;
    createdAt: Date;
  }[];
}): ProductRecord {
  const stock = p.inventory?.stockQuantity ?? 0;
  const threshold = p.inventory?.lowStockThreshold ?? 5;
  const avgRating =
    p.reviews.length > 0
      ? Number(
          (
            p.reviews.reduce((sum, r) => sum + r.rating, 0) / p.reviews.length
          ).toFixed(1)
        )
      : 0;

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    model: p.model,
    isDemo: p.isDemo,
    brand: p.brand.name,
    brandSlug: p.brand.slug,
    category: p.category.name,
    categorySlug: p.category.slug,
    description: p.description,
    specifications: (p.specifications as Record<string, string>) || {},
    sellingPrice: Number(p.sellingPrice.toString()),
    originalPrice: p.originalPrice ? Number(p.originalPrice.toString()) : null,
    warrantyInfo: p.warrantyInfo,
    availabilityStatus: computeAvailability(stock, threshold),
    stockQuantity: stock,
    lowStockThreshold: threshold,
    isFeatured: p.isFeatured,
    isTrending: p.isTrending,
    isActive: p.isActive,
    images: p.images,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      name: v.name,
      colorName: v.colorName,
      colorHex: v.colorHex,
      storageOrSpec: v.storageOrSpec,
      priceOverride: v.priceOverride ? Number(v.priceOverride.toString()) : null,
      stockQuantity: v.stockQuantity,
    })),
    reviews: p.reviews.map((r) => ({
      id: r.id,
      author: r.author,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    })),
    rating: avgRating,
  };
}

async function readStoreSettings(): Promise<StoreSettingsRecord | null> {
  let data: StoreSettingsRecord | null = null;
  if (await isDatabaseAvailable()) {
    const s = await prisma.storeSettings.findUnique({
      where: { id: "default" },
      select: {
        storeName: true,
        upiId: true,
        upiDisplayName: true,
        upiEnabled: true,
        codEnabled: true,
        paymentInstructions: true,
        maxCodAmount: true,
        codFee: true,
        codEligibleLocations: true,
        instagramUrl: true,
        instagramEnabled: true,
        facebookUrl: true,
        facebookEnabled: true,
        youtubeUrl: true,
        youtubeEnabled: true,
        freeDeliveryAbove: true,
        standardDeliveryFee: true,
        storeAddress: true,
        storePhone: true,
        storeEmail: true,
      },
    });
    if (s) {
      data = {
        storeName: s.storeName,
        upiId: s.upiId,
        upiDisplayName: s.upiDisplayName,
        upiEnabled: s.upiEnabled,
        codEnabled: s.codEnabled,
        paymentInstructions: s.paymentInstructions,
        maxCodAmount: Number(s.maxCodAmount.toString()),
        codFee: Number(s.codFee.toString()),
        codEligibleLocations: s.codEligibleLocations,
        instagramUrl: s.instagramUrl,
        instagramEnabled: s.instagramEnabled,
        facebookUrl: s.facebookUrl,
        facebookEnabled: s.facebookEnabled,
        youtubeUrl: s.youtubeUrl,
        youtubeEnabled: s.youtubeEnabled,
        freeDeliveryAbove: Number(s.freeDeliveryAbove.toString()),
        standardDeliveryFee: Number(s.standardDeliveryFee.toString()),
        storeAddress: s.storeAddress,
        storePhone: s.storePhone,
        storeEmail: s.storeEmail,
      };
    }
  }
  return data;
}

// Checkout must use current payment details and fees from the store.
export async function getCheckoutSettings() {
  const data = await readStoreSettings();
  if (!data) throw new HttpError("Checkout settings unavailable. Please retry.", 503);
  const upiId = merchantUpi(data.upiId);
  return { ...data, ...publicContact(data), upiId, upiEnabled: !!upiId && data.upiEnabled !== false };
}

export async function getStoreSettings(): Promise<StoreSettingsRecord> {
  const now = performance.now();
  if (cachedSettings && now - cachedSettings.ts < 60_000) {
    return cachedSettings.data;
  }
  if (pendingSettingsPromise) {
    return pendingSettingsPromise;
  }

  pendingSettingsPromise = (async () => {
    let data = await readStoreSettings();
    if (!data) {
      const db = await readLocalStore();
      data = db.settings;
    }
    cachedSettings = { data, ts: performance.now() };
    return data;
  })().finally(() => {
    pendingSettingsPromise = null;
  });

  return pendingSettingsPromise;
}

export async function getCategories(): Promise<CategoryRecord[]> {
  const now = performance.now();
  if (cachedCategories && now - cachedCategories.ts < CATALOG_TTL_MS) {
    return cachedCategories.data;
  }
  if (pendingCategoriesPromise) {
    return pendingCategoriesPromise;
  }

  pendingCategoriesPromise = (async () => {
    let data: CategoryRecord[];
    if (await isDatabaseAvailable()) {
      const rows = await prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      });
      data = rows.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description || "",
        iconName: c.iconName,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
      }));
    } else {
      const db = await readLocalStore();
      data = db.categories
        .filter((c) => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    }
    cachedCategories = { data, ts: performance.now() };
    return data;
  })().finally(() => {
    pendingCategoriesPromise = null;
  });

  return pendingCategoriesPromise;
}

export async function listProducts(filters?: {
  search?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: string;
  includeInactive?: boolean;
}): Promise<ProductRecord[]> {
  let list: ProductRecord[];
  const now = performance.now();

  if (!filters?.includeInactive && cachedProducts && now - cachedProducts.ts < CATALOG_TTL_MS) {
    list = cachedProducts.data;
  } else if (!filters?.includeInactive && pendingProductsPromise) {
    list = await pendingProductsPromise;
  } else if (!filters?.includeInactive) {
    pendingProductsPromise = (async () => {
      let loaded: ProductRecord[];
      if (await isDatabaseAvailable()) {
        const rows = await prisma.product.findMany({
          where: { isActive: true, ...catalogFilter },
          select: {
            id: true,
            name: true,
            slug: true,
            model: true,
            isDemo: true,
            description: true,
            specifications: true,
            sellingPrice: true,
            originalPrice: true,
            warrantyInfo: true,
            isFeatured: true,
            isTrending: true,
            isActive: true,
            brand: { select: { name: true, slug: true } },
            category: { select: { name: true, slug: true } },
            images: {
              orderBy: { sortOrder: "asc" },
              select: { id: true, url: true, altText: true },
            },
            variants: {
              where: { isActive: true },
              select: {
                id: true,
                sku: true,
                name: true,
                colorName: true,
                colorHex: true,
                storageOrSpec: true,
                priceOverride: true,
                stockQuantity: true,
              },
            },
            inventory: {
              select: { stockQuantity: true, reservedQuantity: true, lowStockThreshold: true },
            },
            reviews: {
              orderBy: { createdAt: "desc" },
              take: 10,
              select: {
                id: true,
                author: true,
                rating: true,
                title: true,
                comment: true,
                createdAt: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        });
        loaded = rows.map(row => {
          const product = mapPrismaProduct(row);
          product.stockQuantity = Math.max(0, product.stockQuantity - (row.inventory?.reservedQuantity ?? 0));
          if (product.variants.length === 1 && product.variants[0].name === "Standard") {
            product.variants[0].stockQuantity = product.stockQuantity;
          }
          return product;
        });
      } else {
        const db = await readLocalStore();
        loaded = db.products.filter((p) => p.isActive && !isDemoProduct(p));
      }
      cachedProducts = { data: loaded, ts: performance.now() };
      return loaded;
    })().finally(() => {
      pendingProductsPromise = null;
    });
    list = await pendingProductsPromise;
  } else if (await isDatabaseAvailable()) {
    const rows = await prisma.product.findMany({
      where: catalogFilter,
      include: {
        brand: { select: { name: true, slug: true } },
        category: { select: { name: true, slug: true } },
        images: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, url: true, altText: true },
        },
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            sku: true,
            name: true,
            colorName: true,
            colorHex: true,
            storageOrSpec: true,
            priceOverride: true,
            stockQuantity: true,
          },
        },
        inventory: {
          select: { stockQuantity: true, reservedQuantity: true, lowStockThreshold: true },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            author: true,
            rating: true,
            title: true,
            comment: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    list = rows.map(row => ({ ...mapPrismaProduct(row), reservedQuantity: row.inventory?.reservedQuantity ?? 0 }));
  } else {
    const db = await readLocalStore();
    list = db.products.filter(p => !isDemoProduct(p));
  }

  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }

  if (filters?.category && filters.category !== "all") {
    list = list.filter((p) => p.categorySlug === filters.category);
  }

  if (filters?.brand && filters.brand !== "all") {
    list = list.filter(
      (p) => p.brandSlug === filters.brand || p.brand.toLowerCase() === filters.brand?.toLowerCase()
    );
  }

  if (typeof filters?.minPrice === "number" && !Number.isNaN(filters.minPrice)) {
    list = list.filter((p) => p.sellingPrice >= filters.minPrice!);
  }

  if (typeof filters?.maxPrice === "number" && !Number.isNaN(filters.maxPrice)) {
    list = list.filter((p) => p.sellingPrice <= filters.maxPrice!);
  }

  if (filters?.inStockOnly) {
    list = list.filter(p => !isDemoProduct(p) && p.stockQuantity > 0 && (!p.variants.length || p.variants.some(v => v.stockQuantity > 0)));
  }

  switch (filters?.sort) {
    case "price_asc":
      list = [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
      break;
    case "price_desc":
      list = [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
      break;
    case "rating":
      list = [...list].sort((a, b) => b.rating - a.rating);
      break;
    default:
      list = [...list].sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        if (a.isTrending !== b.isTrending) return a.isTrending ? -1 : 1;
        return 0;
      });
  }

  return list;
}

export async function getProductBySlug(slug: string): Promise<ProductRecord | null> {
  const all = await listProducts();
  const cachedMatch = all.find((p) => p.slug === slug);
  return cachedMatch ?? null;
}

export async function authenticateUser(email: string, password: string) {
  const normalized = email.trim().toLowerCase();

  if (await isDatabaseAvailable()) {
    const user = await prisma.user.findUnique({
      where: { email: normalized },
      include: { role: true },
    });
    if (!user || !user.isActive) return null;
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) return null;
    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role.name,
      sessionVersion: user.sessionVersion,
    };
  }

  const db = await readLocalStore();
  const user = db.users.find((u) => u.email === normalized && u.isActive);
  if (!user) return null;
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}) {
  const normalized = input.email.trim().toLowerCase();
  const phone = registrationPhone(input.phone);
  if (!phone) throw new HttpError(phoneFormatError, 400);
  const passwordHash = await hashPassword(input.password);

  if (await isDatabaseAvailable()) {
    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email: normalized } });
      if (existing) {
        throw new Error("An account with this email already exists.");
      }
      // Serialize registrations for the same canonical number before checking legacy formats.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(CAST(${phone} AS bigint))`;
      const [match] = await tx.$queryRaw<{ taken: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM "User"
          WHERE regexp_replace("phone", '[^0-9]', '', 'g')
            IN (${phone}, ${"91" + phone}, ${"0" + phone})
        ) AS taken
      `;
      if (match.taken) throw new HttpError(phoneConflict, 409);
      const role = await tx.role.upsert({
        where: { name: RoleType.CUSTOMER },
        update: {},
        create: { name: RoleType.CUSTOMER, description: "Customer role" },
      });
      return tx.user.create({
        data: {
          name: input.name,
          email: normalized,
          phone,
          passwordHash,
          roleId: role.id,
          customerProfile: { create: {} },
        },
        include: { role: true },
      });
    }, { isolationLevel: "ReadCommitted", timeout: 15000 });
    return {
      userId: created.id,
      email: created.email,
      name: created.name,
      role: created.role.name,
    };
  }

  if (process.env.DATABASE_URL || process.env.NODE_ENV === "production") {
    throw new HttpError("Registration unavailable. Please retry shortly.", 503);
  }
  return mutateLocalStore((db) => {
    const existing = db.users.find((u) => u.email === normalized);
    if (existing) {
      throw new Error("An account with this email already exists.");
    }
    if (db.users.some(u => registrationPhone(u.phone ?? "") === phone)) {
      throw new HttpError(phoneConflict, 409);
    }
    const userId = `user-${crypto.randomUUID().slice(0, 8)}`;
    db.users.push({
      id: userId,
      name: input.name,
      email: normalized,
      phone,
      role: "CUSTOMER",
      isActive: true,
      passwordHash,
      addresses: [],
      createdAt: new Date().toISOString(),
    });
    return {
      userId,
      email: normalized,
      name: input.name,
      role: "CUSTOMER" as const,
    };
  });
}

export async function getCustomerAccountData(userId: string) {
  if (await isDatabaseAvailable()) {
    const [user, orders, repairs, customizations] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { addresses: true, role: true },
      }),
      prisma.order.findMany({
        where: { userId },
        include: { items: true, payment: true, coupon: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.repairBooking.findMany({
        where: { userId },
        include: {
          statusHistory: { orderBy: { createdAt: "asc" } },
          payments: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.customization.findMany({
        where: { userId },
        include: { images: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return {
      user: user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role.name,
            addresses: user.addresses,
          }
        : null,
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        userId: o.userId,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        customerPhone: o.customerPhone,
        fulfillmentType: o.fulfillmentType,
        shippingAddress: (o.shippingAddress as Record<string, string>) || null,
        status: o.status,
        subtotal: Number(o.subtotal.toString()),
        deliveryFee: Number(o.deliveryFee.toString()),
        codFee: Number(o.codFee.toString()),
        discountAmount: Number(o.discountAmount.toString()),
        totalAmount: Number(o.totalAmount.toString()),
        paymentUpiId: o.paymentUpiId,
        paymentUpiName: o.paymentUpiName,
        couponCode: o.coupon?.code || null,
        cancellationReason: o.cancellationReason,
        stockDeducted: o.stockDeducted,
        stockRestored: o.stockRestored,
        items: o.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          variantId: i.variantId,
          customizationId: i.customizationId,
          productName: i.productName,
          variantLabel: i.variantLabel,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice.toString()),
          totalPrice: Number(i.totalPrice.toString()),
        })),
        payment: o.payment
          ? {
              id: o.payment.id,
              method: o.payment.method,
              status: o.payment.status,
              amount: Number(o.payment.amount.toString()),
              upiReference: o.payment.upiReference,
              screenshotUrl: o.payment.screenshotUrl,
              submittedAt: o.payment.submittedAt?.toISOString() || null,
              rejectionReason: o.payment.rejectionReason,
              refundReason: o.payment.refundReason,
              refundAmount: o.payment.refundAmount
                ? Number(o.payment.refundAmount.toString())
                : null,
              refundReference: o.payment.refundReference,
              refundedAt: o.payment.refundedAt?.toISOString() || null,
              history: Array.isArray(o.payment.history)
                ? (o.payment.history as unknown as NonNullable<OrderRecord["payment"]>["history"])
                : [],
              verifiedAt: o.payment.verifiedAt?.toISOString() || null,
              verificationNotes: o.payment.verificationNotes,
            }
          : null,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
      })),
      repairs: repairs.map(mapRepairRecord),
      customizations: customizations.map((c) => ({
        id: c.id,
        userId: c.userId,
        orderId: c.orderId,
        mobileBrand: c.mobileBrand,
        mobileModel: c.mobileModel,
        coverType: c.coverType,
        templateName: c.templateName,
        backgroundHex: c.backgroundHex,
        customText: c.customText,
        textColorHex: c.textColorHex,
        transformState: (c.transformState as CustomizationRecord["transformState"]) || {
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
        },
        instructions: c.instructions,
        unitPrice: Number(c.unitPrice.toString()),
        status: c.status,
        originalImageUrl: c.images[0]?.originalUrl || null,
        previewUrl: c.images[0]?.previewUrl || null,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    };
  }

  const db = await readLocalStore();
  const user = db.users.find((u) => u.id === userId) || null;
  return {
    user: user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          addresses: user.addresses,
        }
      : null,
    orders: db.orders.filter((o) => o.userId === userId),
    repairs: db.repairs.filter((r) => r.userId === userId),
    customizations: db.customizations.filter((c) => c.userId === userId),
  };
}

export async function createCustomization(
  input: {
    mobileBrand: string;
    mobileModel: string;
    coverType: string;
    templateName?: string;
    backgroundHex: string;
    customText?: string;
    textColorHex: string;
    transformState: { x: number; y: number; scale: number; rotation: number };
    instructions?: string;
    uploadedImageUrl?: string;
    previewDataUrl?: string;
  },
  userId?: string
): Promise<CustomizationRecord> {
  const unitPrice = CUSTOM_COVER_PRICES[input.coverType] ?? 599;

  if (await isDatabaseAvailable()) {
    const created = await prisma.customization.create({
      data: {
        userId: userId ?? null,
        mobileBrand: input.mobileBrand,
        mobileModel: input.mobileModel,
        coverType: input.coverType,
        templateName: input.templateName || null,
        backgroundHex: input.backgroundHex,
        customText: input.customText || null,
        textColorHex: input.textColorHex,
        transformState: input.transformState,
        instructions: input.instructions || null,
        unitPrice,
        status: CustomizationStatus.PENDING,
        images:
          input.uploadedImageUrl || input.previewDataUrl
            ? {
                create: {
                  originalUrl: input.uploadedImageUrl || input.previewDataUrl || "",
                  previewUrl: input.previewDataUrl || null,
                },
              }
            : undefined,
      },
      include: { images: true },
    });

    return {
      id: created.id,
      userId: created.userId,
      orderId: created.orderId,
      mobileBrand: created.mobileBrand,
      mobileModel: created.mobileModel,
      coverType: created.coverType,
      templateName: created.templateName,
      backgroundHex: created.backgroundHex,
      customText: created.customText,
      textColorHex: created.textColorHex,
      transformState: created.transformState as CustomizationRecord["transformState"],
      instructions: created.instructions,
      unitPrice: Number(created.unitPrice.toString()),
      status: created.status,
      originalImageUrl: created.images[0]?.originalUrl || null,
      previewUrl: created.images[0]?.previewUrl || null,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  return mutateLocalStore((db) => {
    const now = new Date().toISOString();
    const record: CustomizationRecord = {
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      userId: userId ?? null,
      orderId: null,
      mobileBrand: input.mobileBrand,
      mobileModel: input.mobileModel,
      coverType: input.coverType,
      templateName: input.templateName || null,
      backgroundHex: input.backgroundHex,
      customText: input.customText || null,
      textColorHex: input.textColorHex,
      transformState: input.transformState,
      instructions: input.instructions || null,
      unitPrice,
      status: "PENDING",
      originalImageUrl: input.uploadedImageUrl || null,
      previewUrl: input.previewDataUrl || null,
      createdAt: now,
      updatedAt: now,
    };
    db.customizations.unshift(record);
    return record;
  });
}

export async function placeOrderTransaction(
  input: {
    checkoutKey: string;
    expectedTotal: number;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    fulfillmentType: "HOME_DELIVERY" | "STORE_PICKUP";
    paymentMethod?: "UPI_QR" | "CASH_ON_DELIVERY";
    shippingAddress?: Record<string, string>;
    couponCode?: string;
    upiReference?: string;
    screenshotUrl?: string;
    items: {
      productId?: string;
      variantId?: string;
      customizationId?: string;
      quantity: number;
    }[];
  },
  userId?: string
): Promise<OrderRecord> {
  if (!userId || !input.checkoutKey) throw new HttpError("Please refresh checkout.", 400);
  if (input.couponCode) throw new HttpError("Coupons are no longer available. Refresh your cart to review the total.", 409);
  const id = checkoutId(userId, input.checkoutKey);
  const duplicate = () => new HttpError("This cart was already ordered. Check My Orders before trying again.", 409);
  if (!await isDatabaseAvailable()) throw new HttpError("Checkout unavailable. Please retry.", 503);
  if (await prisma.order.findUnique({ where: { id }, select: { id: true } })) throw duplicate();
  const settings = await getCheckoutSettings();
  const paymentMethod = input.paymentMethod || "UPI_QR";
  const normalizedRef = normalizeUpiReference(input.upiReference);
  if (input.screenshotUrl?.trim()) {
    if (paymentMethod !== "UPI_QR") throw new HttpError("Only UPI orders accept payment proof.", 400);
    await requireOwnedProof(input.screenshotUrl, userId);
  }

  if (paymentMethod === "UPI_QR" && settings.upiEnabled === false) {
    throw new HttpError("UPI payment is currently disabled. Please choose another method.", 400);
  }
  if (paymentMethod === "CASH_ON_DELIVERY" && settings.codEnabled === false) {
    throw new HttpError("Cash on Delivery is currently disabled.", 400);
  }

  await maybeReleaseExpiredReservations();
  const orderNumber = `BC-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  {
    const result = await prisma.$transaction(async (tx) => {
      if (paymentMethod === "UPI_QR" && normalizedRef) {
        const dup = await tx.payment.findFirst({
          where: {
            upiReference: normalizedRef,
            status: { not: PaymentStatus.REJECTED },
          },
          select: { id: true },
        });
        if (dup) {
          throw new HttpError(
            "A payment with this UPI reference (UTR) already exists.",
            409
          );
        }
      }
      let subtotal = 0;
      const lineItems: {
        id?: string;
        productId?: string;
        variantId?: string;
        customizationId?: string;
        productName: string;
        variantLabel?: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }[] = [];

      const customizationIds: string[] = [];

      for (const item of input.items) {
        if (item.customizationId) {
          const cust = await tx.customization.findUnique({
            where: { id: item.customizationId, userId, orderId: null },
          });
          if (!cust) throw new Error("Custom cover design not found.");
          const unitPrice = Number(cust.unitPrice.toString());
          const totalPrice = unitPrice * item.quantity;
          subtotal += totalPrice;
          customizationIds.push(cust.id);
          lineItems.push({
            customizationId: cust.id,
            productName: `Custom Cover — ${cust.mobileBrand} ${cust.mobileModel}`,
            variantLabel: cust.coverType,
            quantity: item.quantity,
            unitPrice,
            totalPrice,
          });
        } else if (item.productId) {
          const prod = await tx.product.findUnique({
            where: { id: item.productId },
            include: { inventory: true, variants: true },
          });
          if (!prod || !prod.isActive || isDemoProduct(prod)) {
            throw new Error("One or more selected products are unavailable.");
          }
          const availableStock =
            (prod.inventory?.stockQuantity ?? 0) - (prod.inventory?.reservedQuantity ?? 0);
          if (availableStock < item.quantity) {
            throw new Error(`Insufficient stock for ${prod.name}. Only ${Math.max(0, availableStock)} left.`);
          }
          const reservedRows = await tx.$executeRaw`
            UPDATE "Inventory"
            SET "reservedQuantity" = "reservedQuantity" + ${item.quantity},
                "updatedAt" = NOW()
            WHERE "productId" = ${prod.id}
              AND ("stockQuantity" - "reservedQuantity") >= ${item.quantity}
          `;
          if (reservedRows === 0) {
            throw new Error(`Insufficient stock for ${prod.name}. Another customer just reserved it.`);
          }
          const heldId = await holdVariant(tx, prod.id, prod.variants, item.variantId, item.quantity);
          const variant = prod.variants.find(v => v.id === item.variantId);
          const unitPrice = variant?.priceOverride
            ? Number(variant.priceOverride.toString())
            : Number(prod.sellingPrice.toString());
          const totalPrice = unitPrice * item.quantity;
          subtotal += totalPrice;
          lineItems.push({
            id: heldId,
            productId: prod.id,
            variantId: variant?.id,
            productName: prod.name,
            variantLabel: variant?.name,
            quantity: item.quantity,
            unitPrice,
            totalPrice,
          });
        }
      }

      if (lineItems.length === 0) {
        throw new Error("No valid order items provided.");
      }

      const deliveryFee =
        input.fulfillmentType === "STORE_PICKUP" || subtotal >= settings.freeDeliveryAbove
          ? 0
          : settings.standardDeliveryFee;

      const codFee =
        paymentMethod === "CASH_ON_DELIVERY" ? Number(settings.codFee ?? 0) : 0;

      const totalAmount = Math.max(
        0,
        subtotal + deliveryFee + codFee
      );

      if (Math.round(totalAmount * 100) !== Math.round(input.expectedTotal * 100)) {
        throw new HttpError("The total changed. Refresh checkout or remove and re-add items to get current prices.", 409);
      }

      // Server-side COD eligibility checks
      if (paymentMethod === "CASH_ON_DELIVERY") {
        const issue = codProblem(totalAmount, Number(settings.maxCodAmount ?? 25000),
          settings.codEligibleLocations, input.fulfillmentType === "HOME_DELIVERY" ? input.shippingAddress ?? {} : undefined);
        if (issue) throw new HttpError(issue, 400);
      }

      const isCod = paymentMethod === "CASH_ON_DELIVERY";
      const hasScreenshot = Boolean(input.screenshotUrl && input.screenshotUrl.trim());
      const initialPaymentStatus = isCod
        ? PaymentStatus.COD_PENDING
        : hasScreenshot
        ? PaymentStatus.PENDING_VERIFICATION
        : PaymentStatus.AWAITING_PAYMENT;
      const initialOrderStatus = isCod
        ? OrderStatus.CONFIRMED
        : OrderStatus.PENDING_PAYMENT;
      const nowIso = new Date().toISOString();
      const initialHistory: PaymentHistoryEntry[] = [
        {
          status: initialPaymentStatus,
          note: isCod
            ? "Cash on Delivery order placed"
            : hasScreenshot
            ? "Payment proof submitted with order"
            : "Awaiting UPI payment and screenshot upload",
          actorId: userId ?? null,
          at: nowIso,
        },
      ];

      const created = await tx.order.create({
        data: {
          id,
          orderNumber,
          userId: userId ?? null,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          fulfillmentType: input.fulfillmentType as FulfillmentType,
          shippingAddress: input.shippingAddress ?? undefined,
          status: initialOrderStatus,
          subtotal,
          deliveryFee,
          codFee,
          discountAmount: 0,
          totalAmount,
          paymentUpiId: isCod ? null : settings.upiId,
          paymentUpiName: isCod ? null : settings.upiDisplayName,
          stockDeducted: false,
          stockRestored: false,
          items: { create: lineItems },
          payment: {
            create: {
              method: isCod ? PaymentMethod.CASH_ON_DELIVERY : PaymentMethod.UPI_QR,
              status: initialPaymentStatus,
              amount: totalAmount,
              upiReference: isCod ? null : normalizedRef,
              screenshotUrl: isCod ? null : input.screenshotUrl?.trim() || null,
              submittedAt: !isCod && hasScreenshot ? new Date() : null,
              history: initialHistory as unknown as object,
            },
          },
        },
        include: { items: true, payment: true },
      });

      if (customizationIds.length > 0) {
        const linked = await tx.customization.updateMany({
          where: { id: { in: customizationIds }, userId, orderId: null },
          data: { orderId: created.id },
        });
        if (linked.count !== customizationIds.length) throw new HttpError("Design already ordered.", 409);
      }

      return {
        id: created.id,
        orderNumber: created.orderNumber,
        userId: created.userId,
        customerName: created.customerName,
        customerEmail: created.customerEmail,
        customerPhone: created.customerPhone,
        fulfillmentType: created.fulfillmentType,
        shippingAddress: (created.shippingAddress as Record<string, string>) || null,
        status: created.status,
        subtotal: Number(created.subtotal.toString()),
        deliveryFee: Number(created.deliveryFee.toString()),
        codFee: Number(created.codFee.toString()),
        discountAmount: Number(created.discountAmount.toString()),
        totalAmount: Number(created.totalAmount.toString()),
        paymentUpiId: created.paymentUpiId,
        paymentUpiName: created.paymentUpiName,
        couponCode: null,
        cancellationReason: created.cancellationReason,
        stockDeducted: created.stockDeducted,
        stockRestored: created.stockRestored,
        items: created.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          variantId: i.variantId,
          customizationId: i.customizationId,
          productName: i.productName,
          variantLabel: i.variantLabel,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice.toString()),
          totalPrice: Number(i.totalPrice.toString()),
        })),
        payment: created.payment
          ? {
              id: created.payment.id,
              method: created.payment.method,
              status: created.payment.status,
              amount: Number(created.payment.amount.toString()),
              upiReference: created.payment.upiReference,
              screenshotUrl: created.payment.screenshotUrl,
              submittedAt: created.payment.submittedAt?.toISOString() || null,
              history: Array.isArray(created.payment.history)
                ? (created.payment.history as unknown as PaymentHistoryEntry[])
                : [],
              verifiedAt: null,
              verificationNotes: null,
            }
          : null,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    }, { maxWait: 10_000, timeout: 15_000 }).catch(async error => {
      if (await prisma.order.findUnique({ where: { id }, select: { id: true } })) throw duplicate();
      throw error;
    });
    invalidateCatalogCache();
    notifyCustomer("PLACED", result.id);
    void emitAdminNotification({
      category: paymentMethod === "CASH_ON_DELIVERY" ? "COD_ORDER" : "ORDER",
      title:
        paymentMethod === "CASH_ON_DELIVERY"
          ? `New COD Order ${result.orderNumber}`
          : `New Order ${result.orderNumber}`,
      message: `${result.items.length} item(s) • ₹${result.totalAmount.toLocaleString("en-IN")}`,
      genericTitle:
        paymentMethod === "CASH_ON_DELIVERY"
          ? "New COD Order"
          : "New Product Order",
      genericBody: "A new order was placed. Sign in to review details.",
      referenceId: result.orderNumber,
      targetUrl: "/admin/orders",
      dedupeKey: `order:${result.id}`,
    });
    return result;
  }

}

export async function requestOrderCancellation(
  orderId: string,
  userId: string,
  reason: string
): Promise<OrderRecord> {
  if (await isDatabaseAvailable()) {
    const existing = await prisma.order.findUnique({ where: { id: orderId } });
    if (!existing || existing.userId !== userId) {
      throw new Error("Order not found.");
    }
    if (["SHIPPED", "DELIVERED", "CANCELLED"].includes(existing.status)) {
      throw new Error("This order can no longer be cancelled.");
    }
    const updated = await prisma.order.update({
      where: { id: orderId, status: existing.status },
      data: {
        status: OrderStatus.CANCELLATION_REQUESTED,
        cancellationReason: reason,
      },
      include: { items: true, payment: true, coupon: true },
    });
    void emitAdminNotification({
      category: "CANCELLATION",
      title: `Cancellation Requested: ${updated.orderNumber}`,
      message: reason || "Customer requested order cancellation.",
      genericTitle: "Order Cancellation Request",
      genericBody: "A cancellation request was submitted. Sign in to review.",
      referenceId: updated.orderNumber,
      targetUrl: "/admin/orders",
      dedupeKey: `cancel-req:${updated.id}`,
    });
    return {
      ...updated,
      shippingAddress: (updated.shippingAddress as Record<string, string>) || null,
      subtotal: Number(updated.subtotal.toString()),
      deliveryFee: Number(updated.deliveryFee.toString()),
      codFee: Number(updated.codFee.toString()),
      discountAmount: Number(updated.discountAmount.toString()),
      totalAmount: Number(updated.totalAmount.toString()),
      couponCode: updated.coupon?.code || null,
      items: updated.items.map((i) => ({
        ...i,
        unitPrice: Number(i.unitPrice.toString()),
        totalPrice: Number(i.totalPrice.toString()),
      })),
      payment: updated.payment
        ? {
            id: updated.payment.id,
            method: updated.payment.method,
            status: updated.payment.status,
            amount: Number(updated.payment.amount.toString()),
            upiReference: updated.payment.upiReference,
            screenshotUrl: updated.payment.screenshotUrl,
            verifiedAt: updated.payment.verifiedAt?.toISOString() || null,
            verificationNotes: updated.payment.verificationNotes,
          }
        : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  return mutateLocalStore((db) => {
    const order = db.orders.find((o) => o.id === orderId && o.userId === userId);
    if (!order) throw new Error("Order not found.");
    if (["SHIPPED", "DELIVERED", "CANCELLED"].includes(order.status)) {
      throw new Error("This order can no longer be cancelled.");
    }
    order.status = "CANCELLATION_REQUESTED";
    order.cancellationReason = reason;
    order.updatedAt = new Date().toISOString();
    return order;
  });
}

async function requireOwnedProof(url: string, userId: string) {
  const assetId = /^\/api\/uploads\/asset\/([A-Za-z0-9_-]+)$/.exec(url.trim())?.[1];
  if (assetId) {
    const asset = await prisma.uploadedAsset.findUnique({ where: { id: assetId },
      select: { ownerId: true, folder: true, isPrivate: true } });
    if (asset?.ownerId === userId && asset.isPrivate && asset.folder === "payments") return;
  } else if (process.env.NODE_ENV !== "production") {
    // Development uploads are local UUID filenames with ownership metadata.
    const file = /^\/api\/uploads\/payments\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/.exec(url.trim())?.[1];
    if (file) {
      const fs = await import("node:fs/promises");
      const raw = await fs.readFile(`.data/uploads/payments/.${file}.meta.json`, "utf8").catch(() => "");
      if (raw) {
        const meta = JSON.parse(raw);
        if (meta.ownerId === userId && meta.folder === "payments") return;
      }
    }
  }
  throw new HttpError("Upload a payment screenshot from your own account.", 403);
}

export async function submitOrderPaymentProof(
  orderId: string,
  input: { screenshotUrl: string; upiReference?: string | null },
  userId: string
): Promise<{ ok: true }> {
  if (!userId) throw new HttpError("Please sign in.", 401);
  const screenshotUrl = input.screenshotUrl.trim();
  if (!screenshotUrl) {
    throw new HttpError("Payment screenshot is required.", 400);
  }
  const normalizedRef = normalizeUpiReference(input.upiReference);

  if (!(await isDatabaseAvailable())) {
    throw new HttpError("Payment submission requires a live database connection.", 503);
  }

  await requireOwnedProof(screenshotUrl, userId);

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payment: true, items: true },
    });
    if (!order || !order.payment) {
      return { kind: "NOT_FOUND" as const };
    }
    if (order.userId !== userId) {
      return { kind: "FORBIDDEN" as const };
    }
    if (order.payment.method !== PaymentMethod.UPI_QR) {
      return { kind: "WRONG_METHOD" as const };
    }
    if (order.status !== OrderStatus.PENDING_PAYMENT || order.stockDeducted ||
        (order.payment.status !== PaymentStatus.AWAITING_PAYMENT && order.payment.status !== PaymentStatus.REJECTED)) {
      return { kind: "INVALID_STATE" as const };
    }

    // Commit the release before returning the error. The order row is locked above.
    if (order.payment.status === PaymentStatus.AWAITING_PAYMENT && !order.payment.screenshotUrl &&
        Date.now() >= order.createdAt.getTime() + paymentWindowMs) {
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING_PAYMENT, stockDeducted: false },
        data: { status: OrderStatus.CANCELLED, cancellationReason: `Payment reservation expired after ${paymentWindowMinutes} minutes` },
      });
      if (changed.count) {
        for (const item of order.items) {
          if (!item.productId) continue;
          await releaseVariant(tx, item);
          await tx.$executeRaw`
            UPDATE "Inventory" SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${item.quantity}),
              "updatedAt" = NOW() WHERE "productId" = ${item.productId}
          `;
        }
        await tx.auditLog.create({ data: { actorId: userId, action: "RESERVATION_EXPIRED_ON_PROOF",
          entityType: "Order", entityId: order.id, details: { orderNumber: order.orderNumber } } });
      }
      return { kind: "EXPIRED" as const };
    }

    const dupAssetOnOrder = await tx.payment.findFirst({
      where: {
        screenshotUrl,
        id: { not: order.payment.id },
        status: { not: PaymentStatus.REJECTED },
      },
      select: { id: true },
    });
    const dupAssetOnRepair = await tx.repairBooking.findFirst({
      where: { paymentProofUrl: screenshotUrl },
      select: { id: true },
    });
    if (dupAssetOnOrder || dupAssetOnRepair) {
      throw new HttpError("Please upload a fresh payment screenshot for this order.", 409);
    }

    if (normalizedRef) {
      const dup = await tx.payment.findFirst({
        where: {
          upiReference: normalizedRef,
          id: { not: order.payment.id },
          status: { not: PaymentStatus.REJECTED },
        },
        select: { id: true },
      });
      if (dup) {
        return { kind: "DUPLICATE_UTR" as const };
      }
    }

    const existingHistory = Array.isArray(order.payment.history)
      ? (order.payment.history as unknown as PaymentHistoryEntry[])
      : [];
    const nextHistory: PaymentHistoryEntry[] = [
      ...existingHistory,
      {
        status: PaymentStatus.PENDING_VERIFICATION,
        note: normalizedRef
          ? `Payment screenshot submitted (UTR: ${normalizedRef})`
          : "Payment screenshot submitted",
        actorId: userId ?? null,
        at: new Date().toISOString(),
      },
    ];

    const wasRejected = order.payment.status === PaymentStatus.REJECTED;
    await tx.payment.update({
      where: { id: order.payment.id },
      data: {
        status: PaymentStatus.PENDING_VERIFICATION,
        screenshotUrl,
        upiReference: normalizedRef ?? order.payment.upiReference,
        submittedAt: new Date(),
        rejectionReason: null,
        history: nextHistory as unknown as object,
      },
    });
    await tx.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.PENDING_PAYMENT },
    });
    await tx.auditLog.create({
      data: {
        actorId: userId ?? null,
        action: "PAYMENT_PROOF_SUBMITTED",
        entityType: "Order",
        entityId: order.id,
        details: { orderNumber: order.orderNumber, hasUtr: Boolean(normalizedRef) },
      },
    });

    return { kind: "OK" as const, wasRejected };
  });

  if (txResult.kind === "EXPIRED") {
    invalidateCatalogCache();
    throw new HttpError("Reservation expired. If you have paid, contact the store with your order number. Do not pay again.", 409);
  }
  if (txResult.kind === "NOT_FOUND") throw new HttpError("Order not found.", 404);
  if (txResult.kind === "FORBIDDEN") throw new HttpError("Forbidden.", 403);
  if (txResult.kind === "WRONG_METHOD") {
    throw new HttpError("Payment proof upload applies only to UPI orders.", 400);
  }
  if (txResult.kind === "DUPLICATE_UTR") {
    throw new HttpError("This UPI transaction reference (UTR) is already linked to another order.", 409);
  }
  if (txResult.kind === "INVALID_STATE") {
    throw new HttpError(
      "Payment proof cannot be resubmitted for this order's current status. Please contact the store.",
      409
    );
  }
  void emitAdminNotification({
    category: txResult.wasRejected ? "PAYMENT_RESUBMIT" : "PAYMENT_PROOF",
    title: txResult.wasRejected
      ? "Payment Proof Resubmitted"
      : "Payment Screenshot Submitted",
    message: normalizedRef
      ? `Proof uploaded for order ${orderId} (UTR provided).`
      : `Proof uploaded for order ${orderId}.`,
    genericTitle: txResult.wasRejected
      ? "Payment Proof Resubmitted"
      : "Payment Proof Submitted",
    genericBody: "A payment screenshot awaits verification. Sign in to review.",
    referenceId: orderId,
    targetUrl: "/admin/orders",
    dedupeKey: `proof:${orderId}:${Date.now()}`,
  });
  return { ok: true };
}

export async function verifyOrderPaymentAdmin(
  orderId: string,
  action:
    | "VERIFY"
    | "UNDER_INVESTIGATION"
    | "REJECT"
    | "REFUND_REQUIRED"
    | "REFUNDED"
    | "CASH_COLLECTED",
  notes: string,
  adminId: string,
  extra?: {
    rejectionReason?: string;
    refundReason?: string;
    refundAmount?: number;
    refundReference?: string;
  }
) {
  if (await isDatabaseAvailable()) {
    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, payment: true },
      });
      if (!order || !order.payment) {
        return { kind: "NOT_FOUND" as const };
      }

      const appendHistory = (status: string, note: string): PaymentHistoryEntry[] => {
        const existing = Array.isArray(order.payment?.history)
          ? (order.payment.history as unknown as PaymentHistoryEntry[])
          : [];
        return [
          ...existing,
          { status, note, actorId: adminId, at: new Date().toISOString() },
        ];
      };

      const deductReserved = async () => {
        // Deduct inventory atomically on payment verification / order confirmation
        for (const item of order.items) {
          if (!item.productId) continue;
          const updatedRows = await tx.$queryRaw<
            { id: string; stockQuantity: number; lowStockThreshold: number }[]
          >`
            UPDATE "Inventory"
            SET "stockQuantity" = "stockQuantity" - ${item.quantity},
                "reservedQuantity" = "reservedQuantity" - ${item.quantity},
                "updatedAt" = NOW()
            WHERE "productId" = ${item.productId}
              AND "stockQuantity" >= ${item.quantity} AND "reservedQuantity" >= ${item.quantity}
            RETURNING "id", "stockQuantity", "lowStockThreshold"
          `;
          const invRow = updatedRows[0];
          if (!invRow) {
            throw new Error(`Insufficient stock for ${item.productName} during confirmation.`);
          }
          const newBalance = invRow.stockQuantity;
          await tx.product.update({
            where: { id: item.productId },
            data: {
              availabilityStatus: computeAvailability(newBalance, invRow.lowStockThreshold),
            },
          });
          await tx.inventoryTransaction.create({
            data: {
              inventoryId: invRow.id,
              type: InventoryTransactionType.ORDER_CONFIRMATION_DEDUCTION,
              quantity: -item.quantity,
              balanceAfter: newBalance,
              reason: `Confirmed order ${order.orderNumber}`,
              referenceId: order.id,
              actorId: adminId,
            },
          });
        }

      };

      // Handle non-verification payment lifecycle actions first
      if (action === "UNDER_INVESTIGATION") {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.UNDER_INVESTIGATION,
            verificationNotes: notes || "Payment under bank verification investigation",
            history: appendHistory(
              PaymentStatus.UNDER_INVESTIGATION,
              notes || "Marked under investigation by admin"
            ) as unknown as object,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "PAYMENT_UNDER_INVESTIGATION",
            entityType: "Order",
            entityId: order.id,
            details: { orderNumber: order.orderNumber, notes },
          },
        });
        return { kind: "OK" as const };
      }

      if (action === "REFUND_REQUIRED") {
        const reason = extra?.refundReason || notes || "Manual UPI refund required";
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.REFUND_REQUIRED,
            refundReason: reason,
            history: appendHistory(
              PaymentStatus.REFUND_REQUIRED,
              reason
            ) as unknown as object,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "PAYMENT_REFUND_REQUIRED",
            entityType: "Order",
            entityId: order.id,
            details: { orderNumber: order.orderNumber, reason },
          },
        });
        return { kind: "OK" as const };
      }

      if (action === "REFUNDED") {
        if (order.payment.status === PaymentStatus.REFUNDED) {
          return { kind: "CONFLICT" as const };
        }
        const refundAmount = Number(extra?.refundAmount ?? order.payment.amount.toString());
        const refundRef = (extra?.refundReference || "").trim();
        if (!refundRef) {
          return { kind: "MISSING_REFUND_REF" as const };
        }
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.REFUNDED,
            refundAmount,
            refundReference: refundRef,
            refundedAt: new Date(),
            refundedById: adminId,
            verificationNotes: notes || "Manual UPI refund confirmed",
            history: appendHistory(
              PaymentStatus.REFUNDED,
              `Manual refund ₹${refundAmount} (Ref: ${refundRef})`
            ) as unknown as object,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "PAYMENT_REFUNDED_MANUAL",
            entityType: "Order",
            entityId: order.id,
            details: { orderNumber: order.orderNumber, refundAmount, refundRef },
          },
        });
        return { kind: "OK" as const };
      }

      if (action === "CASH_COLLECTED") {
        if (order.payment.method !== PaymentMethod.CASH_ON_DELIVERY) {
          return { kind: "WRONG_METHOD" as const };
        }
        if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.CANCELLATION_REQUESTED ||
            order.payment.status !== PaymentStatus.COD_PENDING) return { kind: "CONFLICT" as const };
        const claim = await tx.order.updateMany({
          where: { id: order.id, stockDeducted: false, status: order.status },
          data: { stockDeducted: true },
        });
        if (!claim.count) return { kind: "CONFLICT" as const };
        await deductReserved();
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.CASH_COLLECTED,
            verifiedById: adminId,
            verifiedAt: new Date(),
            verificationNotes: notes || "COD cash collected",
            history: appendHistory(
              PaymentStatus.CASH_COLLECTED,
              notes || "Cash on Delivery payment collected"
            ) as unknown as object,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "COD_CASH_COLLECTED",
            entityType: "Order",
            entityId: order.id,
            details: { orderNumber: order.orderNumber, notes },
          },
        });
        return { kind: "OK" as const };
      }

      if (order.status === OrderStatus.CANCELLED) {
        return { kind: "ALREADY_CANCELLED" as const };
      }

      // Reject expired pending reservations even before cleanup cron/sweep runs.
      // Return structured result so the cancellation & stock release COMMIT before responding 409.
      if (
        action === "VERIFY" &&
        order.status === OrderStatus.PENDING_PAYMENT &&
        !order.stockDeducted &&
        order.payment.method === PaymentMethod.UPI_QR &&
        order.payment.status === PaymentStatus.AWAITING_PAYMENT &&
        !order.payment.screenshotUrl &&
        Date.now() - order.createdAt.getTime() >= paymentWindowMs
      ) {
        const transitioned = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PENDING_PAYMENT,
            stockDeducted: false,
          },
          data: {
            status: OrderStatus.CANCELLED,
            cancellationReason:
              `Reservation expired after ${paymentWindowMinutes} minutes prior to payment verification`,
          },
        });
        if (transitioned.count > 0) {
          for (const item of order.items) {
            if (!item.productId) continue;
            await releaseVariant(tx, item);
            await tx.$executeRaw`
              UPDATE "Inventory"
              SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${item.quantity}),
                  "updatedAt" = NOW()
              WHERE "productId" = ${item.productId}
            `;
          }
          await tx.auditLog.create({
            data: {
              actorId: adminId,
              action: "RESERVATION_EXPIRED_ON_VERIFY",
              entityType: "Order",
              entityId: order.id,
              details: { orderNumber: order.orderNumber },
            },
          });
        }
        return { kind: "EXPIRED" as const };
      }

      if (action === "REJECT") {
        const reason = extra?.rejectionReason || notes || "Payment proof could not be verified";
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.REJECTED,
            rejectionReason: reason,
            verifiedById: adminId,
            verifiedAt: new Date(),
            verificationNotes: reason,
            history: appendHistory(PaymentStatus.REJECTED, reason) as unknown as object,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "PAYMENT_REJECTED",
            entityType: "Order",
            entityId: order.id,
            details: { orderNumber: order.orderNumber, reason },
          },
        });
        return { kind: "OK" as const };
      }

      if (order.payment.status === PaymentStatus.VERIFIED) {
        return { kind: "OK" as const };
      }

      // Atomically claim the order for confirmation so concurrent verify requests cannot double-deduct stock
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: OrderStatus.PENDING_PAYMENT,
          stockDeducted: false,
        },
        data: {
          status: OrderStatus.CONFIRMED,
          stockDeducted: true,
        },
      });
      if (claimed.count === 0) {
        return { kind: "CONFLICT" as const };
      }

      await deductReserved();

      await tx.payment.update({
        where: { id: order.payment.id },
        data: {
          status: PaymentStatus.VERIFIED,
          verifiedById: adminId,
          verifiedAt: new Date(),
          verificationNotes: notes || "UPI UTR verified by admin",
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "PAYMENT_VERIFIED_AND_ORDER_CONFIRMED",
          entityType: "Order",
          entityId: order.id,
          details: { orderNumber: order.orderNumber, notes },
        },
      });

      return { kind: "OK" as const };
    }, { maxWait: 10_000, timeout: 15_000 });

    invalidateCatalogCache();

    if (txResult.kind === "NOT_FOUND") {
      throw new HttpError("Order or payment record not found.", 404);
    }
    if (txResult.kind === "MISSING_REFUND_REF") {
      throw new HttpError("Refund transaction reference is required to mark as refunded.", 400);
    }
    if (txResult.kind === "WRONG_METHOD") {
      throw new HttpError("Cash collected applies only to Cash on Delivery orders.", 400);
    }
    if (txResult.kind === "ALREADY_CANCELLED") {
      throw new HttpError(
        "This order has expired or been cancelled and its stock reservation was released. It cannot be confirmed.",
        409
      );
    }
    if (txResult.kind === "EXPIRED") {
      throw new HttpError(
        `Reservation expired after ${paymentWindowMinutes} minutes. Stock has been released and this order cannot be confirmed.`,
        409
      );
    }
    if (txResult.kind === "CONFLICT") {
      throw new HttpError(
        "Order state changed concurrently. Please refresh and try again.",
        409
      );
    }
    if (action === "VERIFY" || action === "CASH_COLLECTED" || action === "REFUNDED") notifyCustomer(action, orderId);
    if (action === "UNDER_INVESTIGATION") {
      void emitAdminNotification({
        category: "INVESTIGATION",
        title: `Payment Under Investigation`,
        message: notes || `Order ${orderId} marked under bank investigation.`,
        genericTitle: "Payment Investigation",
        genericBody: "A payment has been marked under investigation.",
        referenceId: orderId,
        targetUrl: "/admin/orders",
        dedupeKey: `investigation:${orderId}:${Date.now()}`,
      });
    } else if (action === "REFUND_REQUIRED" || action === "REFUNDED") {
      void emitAdminNotification({
        category: "REFUND",
        title: action === "REFUND_REQUIRED" ? "Refund Required" : "Manual Refund Recorded",
        message: extra?.refundReason || extra?.refundReference || `Order ${orderId} refund update.`,
        genericTitle: "Refund Status Update",
        genericBody: "An order refund status was updated. Sign in to review.",
        referenceId: orderId,
        targetUrl: "/admin/orders",
        dedupeKey: `refund:${orderId}:${action}`,
      });
    }
    return { ok: true };
  }

  return mutateLocalStore((db) => {
    const order = db.orders.find((o) => o.id === orderId);
    if (!order || !order.payment) throw new Error("Order not found.");
    if (order.status === "CANCELLED") {
      throw new Error(
        "This order has expired or been cancelled and its stock reservation was released. It cannot be confirmed."
      );
    }
    if (
      action === "VERIFY" &&
      order.status === "PENDING_PAYMENT" &&
      !order.stockDeducted &&
      Date.now() - new Date(order.createdAt).getTime() >= paymentWindowMs
    ) {
      order.status = "CANCELLED";
      order.cancellationReason =
        `Reservation expired after ${paymentWindowMinutes} minutes prior to payment verification`;
      order.updatedAt = new Date().toISOString();
      throw new Error(
        `Reservation expired after ${paymentWindowMinutes} minutes. Stock has been released and this order cannot be confirmed.`
      );
    }
    const now = new Date().toISOString();

    if (action === "REJECT") {
      order.payment.status = "REJECTED";
      order.payment.verifiedAt = now;
      order.payment.verificationNotes = notes || "UPI reference could not be verified";
      order.updatedAt = now;
      db.auditLogs.unshift({
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        actorId: adminId,
        action: "PAYMENT_REJECTED",
        entityType: "Order",
        entityId: order.id,
        details: { orderNumber: order.orderNumber, notes },
        createdAt: now,
      });
      return { ok: true };
    }

    if (order.payment.status === "VERIFIED") return { ok: true };

    if (!order.stockDeducted) {
      for (const item of order.items) {
        if (!item.productId) continue;
        const prod = db.products.find((p) => p.id === item.productId);
        if (!prod || prod.stockQuantity < item.quantity) {
          throw new Error(`Insufficient stock for ${item.productName}.`);
        }
        prod.stockQuantity -= item.quantity;
        prod.availabilityStatus = computeAvailability(
          prod.stockQuantity,
          prod.lowStockThreshold
        );
        db.inventoryTransactions.unshift({
          id: `inv-${crypto.randomUUID().slice(0, 8)}`,
          productId: prod.id,
          productName: prod.name,
          type: "ORDER_CONFIRMATION_DEDUCTION",
          quantity: -item.quantity,
          balanceAfter: prod.stockQuantity,
          reason: `Confirmed order ${order.orderNumber}`,
          referenceId: order.id,
          createdAt: now,
        });
      }
      order.stockDeducted = true;
    }

    order.payment.status = "VERIFIED";
    order.payment.verifiedAt = now;
    order.payment.verificationNotes = notes || "Verified by admin";
    order.status = "CONFIRMED";
    order.updatedAt = now;

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "PAYMENT_VERIFIED_AND_ORDER_CONFIRMED",
      entityType: "Order",
      entityId: order.id,
      details: { orderNumber: order.orderNumber, notes },
      createdAt: now,
    });
    return { ok: true };
  });
}

const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ["CANCELLATION_REQUESTED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "PACKED", "READY_FOR_PICKUP", "CANCELLATION_REQUESTED", "CANCELLED"],
  PROCESSING: ["PACKED", "READY_FOR_PICKUP", "CANCELLATION_REQUESTED", "CANCELLED"],
  PACKED: ["SHIPPED", "READY_FOR_PICKUP", "CANCELLATION_REQUESTED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  READY_FOR_PICKUP: ["DELIVERED", "CANCELLATION_REQUESTED", "CANCELLED"],
  DELIVERED: [],
  CANCELLATION_REQUESTED: ["CANCELLED", "CONFIRMED", "PROCESSING"],
  CANCELLED: [],
};

export async function updateOrderStatusAdmin(
  orderId: string,
  status: OrderRecord["status"],
  adminId: string
) {
  if (await isDatabaseAvailable()) {
    const txResult = await prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: { items: true, payment: true },
        });
        if (!order) return { kind: "NOT_FOUND" as const };

        if (order.status === status) {
          return { kind: "OK" as const }; // Idempotent no-op
        }

        const allowed = ALLOWED_ORDER_TRANSITIONS[order.status] ?? [];
        if (!allowed.includes(status as OrderStatus)) {
          return {
            kind: "INVALID_TRANSITION" as const,
            from: order.status,
            to: status,
          };
        }

        // Prevent reopening an unpaid order into CONFIRMED/PROCESSING without verified payment
        if (
          order.status === OrderStatus.CANCELLATION_REQUESTED &&
          (status === "CONFIRMED" || status === "PROCESSING") &&
          order.payment?.status !== PaymentStatus.VERIFIED
        ) {
          return { kind: "UNPAID_ORDER" as const };
        }

        let stockRestored = order.stockRestored;

        if (status === "CANCELLED") {
          const claimed = await tx.order.updateMany({
            where: {
              id: orderId,
              status: order.status,
              stockDeducted: order.stockDeducted,
            },
            data: {
              status: OrderStatus.CANCELLED,
              stockRestored: order.stockDeducted ? true : order.stockRestored,
            },
          });
          if (claimed.count === 0) {
            return { kind: "CONFLICT" as const };
          }

          if (!order.stockRestored) {
            for (const item of order.items) await releaseVariant(tx, item);
          }
          if (!order.stockDeducted) {
            for (const item of order.items) {
              if (!item.productId) continue;
              const released = await tx.$executeRaw`
                UPDATE "Inventory"
                SET "reservedQuantity" = "reservedQuantity" - ${item.quantity},
                    "updatedAt" = NOW()
                WHERE "productId" = ${item.productId}
                  AND "reservedQuantity" >= ${item.quantity}
              `;
              if (released === 0) {
                throw new HttpError(
                  `Inventory reservation consistency check failed for ${item.productName}.`,
                  409
                );
              }
            }
          } else if (!order.stockRestored) {
            for (const item of order.items) {
              if (!item.productId) continue;
              const updatedRows = await tx.$queryRaw<
                { id: string; stockQuantity: number; lowStockThreshold: number }[]
              >`
                UPDATE "Inventory"
                SET "stockQuantity" = "stockQuantity" + ${item.quantity},
                    "updatedAt" = NOW()
                WHERE "productId" = ${item.productId}
                RETURNING "id", "stockQuantity", "lowStockThreshold"
              `;
              const invRow = updatedRows[0];
              if (invRow) {
                await tx.product.update({
                  where: { id: item.productId },
                  data: {
                    availabilityStatus: computeAvailability(
                      invRow.stockQuantity,
                      invRow.lowStockThreshold
                    ),
                  },
                });
                await tx.inventoryTransaction.create({
                  data: {
                    inventoryId: invRow.id,
                    type: InventoryTransactionType.CANCELLATION_RESTORATION,
                    quantity: item.quantity,
                    balanceAfter: invRow.stockQuantity,
                    reason: `Restored from cancelled order ${order.orderNumber}`,
                    referenceId: order.id,
                    actorId: adminId,
                  },
                });
              }
            }
            stockRestored = true;
          }
        } else {
          const updated = await tx.order.updateMany({
            where: { id: orderId, status: order.status },
            data: { status: status as OrderStatus },
          });
          if (updated.count === 0) {
            return { kind: "CONFLICT" as const };
          }
        }

        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: `ORDER_STATUS_${status}`,
            entityType: "Order",
            entityId: order.id,
            details: {
              orderNumber: order.orderNumber,
              fromStatus: order.status,
              stockRestored,
            },
          },
        });
        return { kind: "OK" as const };
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    invalidateCatalogCache();

    if (txResult.kind === "NOT_FOUND") {
      throw new HttpError("Order not found.", 404);
    }
    if (txResult.kind === "INVALID_TRANSITION") {
      throw new HttpError(
        `Invalid order status transition from ${txResult.from} to ${txResult.to}. Verify payment first.`,
        409
      );
    }
    if (txResult.kind === "UNPAID_ORDER") {
      throw new HttpError(
        "Cannot confirm or process an order without verified payment.",
        409
      );
    }
    if (txResult.kind === "CONFLICT") {
      throw new HttpError(
        "Order status changed concurrently. Please refresh and retry.",
        409
      );
    }
    if (status === "SHIPPED" || status === "DELIVERED" || status === "READY_FOR_PICKUP") notifyCustomer(status, orderId);
    return { ok: true };
  }

  return mutateLocalStore((db) => {
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found.");
    const now = new Date().toISOString();

    if (status === "CANCELLED" && order.stockDeducted && !order.stockRestored) {
      for (const item of order.items) {
        if (!item.productId) continue;
        const prod = db.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQuantity += item.quantity;
          prod.availabilityStatus = computeAvailability(
            prod.stockQuantity,
            prod.lowStockThreshold
          );
          db.inventoryTransactions.unshift({
            id: `inv-${crypto.randomUUID().slice(0, 8)}`,
            productId: prod.id,
            productName: prod.name,
            type: "CANCELLATION_RESTORATION",
            quantity: item.quantity,
            balanceAfter: prod.stockQuantity,
            reason: `Restored from cancelled order ${order.orderNumber}`,
            referenceId: order.id,
            createdAt: now,
          });
        }
      }
      order.stockRestored = true;
    }

    order.status = status;
    order.updatedAt = now;
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: `ORDER_STATUS_${status}`,
      entityType: "Order",
      entityId: order.id,
      details: { orderNumber: order.orderNumber },
      createdAt: now,
    });
    return { ok: true };
  });
}

export async function adjustInventoryAdmin(
  input: {
    productId: string;
    delta: number;
    reason: string;
    lowStockThreshold?: number;
  },
  adminId: string
) {
  await maybeReleaseExpiredReservations();
  if (await isDatabaseAvailable()) {
    const result = await prisma.$transaction(
      async (tx) => {
        const updatedRows = await tx.$queryRaw<
          {
            id: string;
            stockQuantity: number;
            reservedQuantity: number;
            lowStockThreshold: number;
          }[]
        >`
          UPDATE "Inventory"
          SET "stockQuantity" = "stockQuantity" + ${input.delta},
              "lowStockThreshold" = COALESCE(${input.lowStockThreshold ?? null}::int, "lowStockThreshold"),
              "updatedAt" = NOW()
          WHERE "productId" = ${input.productId}
            AND ("stockQuantity" + ${input.delta}) >= 0
            AND ("stockQuantity" + ${input.delta}) >= "reservedQuantity"
          RETURNING "id", "stockQuantity", "reservedQuantity", "lowStockThreshold"
        `;
        const invRow = updatedRows[0];
        if (!invRow) {
          const exists = await tx.inventory.findUnique({
            where: { productId: input.productId },
            select: { stockQuantity: true, reservedQuantity: true },
          });
          if (!exists) {
            throw new HttpError("Inventory record not found.", 404);
          }
          throw new HttpError(
            `Adjustment rejected: stock (${exists.stockQuantity}) cannot drop below 0 or reserved quantity (${exists.reservedQuantity}).`,
            409
          );
        }

        const newBalance = invRow.stockQuantity;
        await tx.product.update({
          where: { id: input.productId },
          data: {
            availabilityStatus: computeAvailability(
              newBalance,
              invRow.lowStockThreshold
            ),
          },
        });
        await tx.inventoryTransaction.create({
          data: {
            inventoryId: invRow.id,
            type: InventoryTransactionType.MANUAL_ADJUSTMENT,
            quantity: input.delta,
            balanceAfter: newBalance,
            reason: input.reason,
            actorId: adminId,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: "INVENTORY_ADJUSTMENT",
            entityType: "Product",
            entityId: input.productId,
            details: {
              delta: input.delta,
              balanceAfter: newBalance,
              reservedQuantity: invRow.reservedQuantity,
              reason: input.reason,
            },
          },
        });
        return {
          stockQuantity: newBalance,
          lowStockThreshold: invRow.lowStockThreshold,
        };
      },
      { maxWait: 10_000, timeout: 15_000 }
    );
    invalidateCatalogCache();
    if (result.stockQuantity === 0) {
      void emitAdminNotification({
        category: "OUT_OF_STOCK",
        title: "Product Out of Stock",
        message: `Product ${input.productId} reached 0 stock (${input.reason}).`,
        genericTitle: "Out of Stock Alert",
        genericBody: "A product is now out of stock. Sign in to restock.",
        referenceId: input.productId,
        targetUrl: "/admin/inventory",
        dedupeKey: `oos:${input.productId}:${new Date().toISOString().slice(0, 13)}`,
      });
    } else if (result.stockQuantity <= result.lowStockThreshold) {
      void emitAdminNotification({
        category: "LOW_STOCK",
        title: "Low Stock Alert",
        message: `Product ${input.productId} has ${result.stockQuantity} unit(s) left.`,
        genericTitle: "Low Stock Alert",
        genericBody: "A product is running low on stock. Sign in to review.",
        referenceId: input.productId,
        targetUrl: "/admin/inventory",
        dedupeKey: `low:${input.productId}:${new Date().toISOString().slice(0, 13)}`,
      });
    }
    return { stockQuantity: result.stockQuantity };
  }

  return mutateLocalStore((db) => {
    const prod = db.products.find((p) => p.id === input.productId);
    if (!prod) throw new Error("Product not found.");
    const newBalance = prod.stockQuantity + input.delta;
    if (newBalance < 0) throw new Error("Stock cannot become negative.");
    prod.stockQuantity = newBalance;
    if (typeof input.lowStockThreshold === "number") {
      prod.lowStockThreshold = input.lowStockThreshold;
    }
    prod.availabilityStatus = computeAvailability(newBalance, prod.lowStockThreshold);
    const now = new Date().toISOString();
    db.inventoryTransactions.unshift({
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      productId: prod.id,
      productName: prod.name,
      type: "MANUAL_ADJUSTMENT",
      quantity: input.delta,
      balanceAfter: newBalance,
      reason: input.reason,
      createdAt: now,
    });
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "INVENTORY_ADJUSTMENT",
      entityType: "Product",
      entityId: prod.id,
      details: { delta: input.delta, balanceAfter: newBalance, reason: input.reason },
      createdAt: now,
    });
    return { stockQuantity: newBalance };
  });
}

export async function bookRepair(
  input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    mobileBrand: string;
    deviceModel: string;
    repairCategory: RepairBookingRecord["repairCategory"];
    issueDescription: string;
    preferredDate: string;
    imageUrls: string[];
  },
  userId?: string
): Promise<RepairBookingRecord> {
  const referenceNumber = `REP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  if (await isDatabaseAvailable()) {
    const created = await prisma.repairBooking.create({
      data: {
        referenceNumber,
        userId: userId ?? null,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail || null,
        mobileBrand: input.mobileBrand,
        deviceModel: input.deviceModel,
        repairCategory: input.repairCategory as RepairCategory,
        issueDescription: input.issueDescription,
        imageUrls: input.imageUrls,
        preferredDate: new Date(input.preferredDate),
        status: RepairStatus.BOOKING_RECEIVED,
        statusHistory: {
          create: {
            status: RepairStatus.BOOKING_RECEIVED,
            note: "Booking submitted online",
          },
        },
      },
      include: { statusHistory: { orderBy: { createdAt: "asc" } } },
    });

    notifyCustomer("BOOKING_RECEIVED", created.id);
    void emitAdminNotification({
      category: "REPAIR",
      title: `New Repair Booking ${created.referenceNumber}`,
      message: `${created.mobileBrand} ${created.deviceModel} • ${created.repairCategory.replace(/_/g, " ")}`,
      genericTitle: "New Repair Booking",
      genericBody: "A new device repair request was submitted. Sign in to view.",
      referenceId: created.referenceNumber,
      targetUrl: "/admin/repairs",
      dedupeKey: `repair:${created.id}`,
    });

    return {
      id: created.id,
      referenceNumber: created.referenceNumber,
      userId: created.userId,
      customerName: created.customerName,
      customerPhone: created.customerPhone,
      customerEmail: created.customerEmail,
      mobileBrand: created.mobileBrand,
      deviceModel: created.deviceModel,
      repairCategory: created.repairCategory,
      issueDescription: created.issueDescription,
      imageUrls: (created.imageUrls as string[]) || [],
      preferredDate: created.preferredDate.toISOString().split("T")[0],
      status: created.status,
      diagnosisNotes: created.diagnosisNotes,
      estimatedCost: null,
      finalCost: null,
      customerApproved: created.customerApproved,
      statusHistory: created.statusHistory.map((h) => ({
        id: h.id,
        status: h.status,
        note: h.note,
        createdAt: h.createdAt.toISOString(),
      })),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  return mutateLocalStore((db) => {
    const now = new Date().toISOString();
    const record: RepairBookingRecord = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      referenceNumber,
      userId: userId ?? null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail || null,
      mobileBrand: input.mobileBrand,
      deviceModel: input.deviceModel,
      repairCategory: input.repairCategory,
      issueDescription: input.issueDescription,
      imageUrls: input.imageUrls,
      preferredDate: input.preferredDate,
      status: "BOOKING_RECEIVED",
      diagnosisNotes: null,
      estimatedCost: null,
      finalCost: null,
      customerApproved: false,
      statusHistory: [
        {
          id: `rh-${crypto.randomUUID().slice(0, 6)}`,
          status: "BOOKING_RECEIVED",
          note: "Booking submitted online",
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.repairs.unshift(record);
    return record;
  });
}

export async function lookupRepairTracking(query: string, userId: string, sessionVersion: number) {
  if (!userId) throw new HttpError("Sign in to track your repair.", 401);
  const q = query.trim();
  if (!q || q.length > 80) return null;
  if (!await isDatabaseAvailable()) throw new HttpError("Repair tracking is temporarily unavailable.", 503);
  const phone = registrationPhone(q);
  const match = phone
    ? { customerPhone: { in: [phone, "+91" + phone, "91" + phone, "0" + phone, q] } }
    : { referenceNumber: { equals: q, mode: "insensitive" as const } };
  const row = await prisma.repairBooking.findFirst({
    where: { userId, user: { isActive: true, sessionVersion, role: { name: "CUSTOMER" } }, ...match },
    orderBy: { createdAt: "desc" },
    select: {
      referenceNumber: true, mobileBrand: true, deviceModel: true, repairCategory: true,
      status: true, diagnosisNotes: true, estimatedCost: true, finalCost: true,
    },
  });
  if (!row) return null;
  return {
    ...row,
    estimatedCost: row.estimatedCost == null ? null : Number(row.estimatedCost),
    finalCost: row.finalCost == null ? null : Number(row.finalCost),
  };
}

type RepairRowWithRelations = {
  id: string;
  referenceNumber: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  mobileBrand: string;
  deviceModel: string;
  repairCategory: RepairCategory;
  issueDescription: string;
  imageUrls: unknown;
  preferredDate: Date;
  expectedCompletionDate: Date | null;
  status: RepairStatus;
  diagnosisNotes: string | null;
  workPerformed: string | null;
  warrantyInfo: string | null;
  rejectionReason: string | null;
  estimatedCost: { toString(): string } | null;
  partsCost: { toString(): string } | null;
  serviceCharge: { toString(): string } | null;
  extraCharge: { toString(): string } | null;
  discountAmount: { toString(): string } | null;
  finalCost: { toString(): string } | null;
  advancePaid: { toString(): string };
  balancePaid: { toString(): string };
  customerApproved: boolean;
  paymentRequested: boolean;
  paymentRequestedAt: Date | null;
  paymentPreference: string | null;
  paymentStatus: string;
  upiReference: string | null;
  paymentProofUrl: string | null;
  paymentSubmittedAt: Date | null;
  paymentRejectionReason: string | null;
  collectedAt: Date | null;
  statusHistory: Array<{
    id: string;
    status: RepairStatus;
    note: string | null;
    updatedById: string | null;
    createdAt: Date;
  }>;
  payments?: Array<{
    id: string;
    repairBookingId: string;
    amount: { toString(): string };
    method: string;
    kind: string;
    paymentLocation: string | null;
    upiReference: string | null;
    proofUrl: string | null;
    receiptNumber: string | null;
    note: string | null;
    recordedById: string | null;
    createdAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
};

function mapRepairRecord(r: RepairRowWithRelations): RepairBookingRecord {
  const payments = (r.payments || []).map((p) => ({
    id: p.id,
    repairId: p.repairBookingId,
    amount: Number(p.amount.toString()),
    method: (p.method as RepairPaymentMethod) || "OTHER",
    kind: (p.kind as RepairPaymentKind) || "BALANCE",
    paymentLocation: p.paymentLocation,
    upiReference: p.upiReference,
    proofUrl: p.proofUrl,
    receiptNumber: p.receiptNumber,
    note: p.note,
    recordedByUserId: p.recordedById,
    createdAt: p.createdAt.toISOString(),
  }));

  const advanceAndBalance = payments
    .filter((p) => p.kind === "ADVANCE" || p.kind === "BALANCE")
    .reduce((sum, p) => sum + p.amount, 0);
  const refunded = payments
    .filter((p) => p.kind === "REFUND")
    .reduce((sum, p) => sum + p.amount, 0);
  const legacyPaid = Number(r.advancePaid?.toString() || 0) + Number(r.balancePaid?.toString() || 0);
  const paidAmount = payments.length > 0 ? Math.max(0, advanceAndBalance - refunded) : legacyPaid;
  const finalCost = r.finalCost != null ? Number(r.finalCost.toString()) : null;
  const estimatedCost = r.estimatedCost != null ? Number(r.estimatedCost.toString()) : null;
  const targetTotal = finalCost ?? estimatedCost ?? 0;
  const remainingBalance = Math.max(0, targetTotal - paidAmount);

  return {
    id: r.id,
    referenceNumber: r.referenceNumber,
    userId: r.userId,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    customerEmail: r.customerEmail,
    mobileBrand: r.mobileBrand,
    deviceModel: r.deviceModel,
    repairCategory: r.repairCategory,
    issueDescription: r.issueDescription,
    imageUrls: (r.imageUrls as string[]) || [],
    preferredDate: r.preferredDate.toISOString().split("T")[0],
    expectedCompletionDate: r.expectedCompletionDate
      ? r.expectedCompletionDate.toISOString().split("T")[0]
      : null,
    status: r.status,
    diagnosisNotes: r.diagnosisNotes,
    workPerformed: r.workPerformed,
    warrantyInfo: r.warrantyInfo,
    rejectionReason: r.rejectionReason,
    estimatedCost,
    partsCost: r.partsCost != null ? Number(r.partsCost.toString()) : null,
    serviceCharge: r.serviceCharge != null ? Number(r.serviceCharge.toString()) : null,
    extraCharge: r.extraCharge != null ? Number(r.extraCharge.toString()) : null,
    discountAmount: r.discountAmount != null ? Number(r.discountAmount.toString()) : null,
    finalCost,
    customerApproved: r.customerApproved,
    paymentRequested: r.paymentRequested,
    paymentRequestedAt: r.paymentRequestedAt?.toISOString() || null,
    paymentPreference: r.paymentPreference,
    paymentStatus: (r.paymentStatus as RepairBookingRecord["paymentStatus"]) || "UNPAID",
    upiReference: r.upiReference,
    paymentProofUrl: r.paymentProofUrl,
    paymentSubmittedAt: r.paymentSubmittedAt?.toISOString() || null,
    paymentRejectionReason: r.paymentRejectionReason,
    collectedAt: r.collectedAt?.toISOString() || null,
    paidAmount,
    remainingBalance,
    payments,
    statusHistory: r.statusHistory.map((h) => ({
      id: h.id,
      status: h.status,
      note: h.note,
      createdByUserId: h.updatedById,
      createdAt: h.createdAt.toISOString(),
    })),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function getCustomerRepairs(userId: string): Promise<RepairBookingRecord[]> {
  if (!(await isDatabaseAvailable())) {
    const db = await readLocalStore();
    return db.repairs.filter((r) => r.userId === userId);
  }
  const rows = await prisma.repairBooking.findMany({
    where: { userId },
    include: {
      statusHistory: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapRepairRecord);
}

export async function submitCustomerRepairPaymentProof(
  userId: string,
  repairId: string,
  input: {
    mode: "ONLINE_UPI" | "PAY_AT_STORE";
    screenshotUrl?: string;
    upiReference?: string;
  }
) {
  if (!(await isDatabaseAvailable())) {
    throw new HttpError("Database unavailable. Please try again shortly.", 503);
  }

  const normalizedUtr = input.upiReference ? normalizeUpiReference(input.upiReference) : null;
  if (input.mode === "ONLINE_UPI") {
    if (!input.screenshotUrl) {
      throw new HttpError("Please upload a valid payment screenshot.", 400);
    }
    await requireOwnedProof(input.screenshotUrl, userId);
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "RepairBooking" WHERE "id" = ${repairId} FOR UPDATE`;
    const booking = await tx.repairBooking.findUnique({
      where: { id: repairId },
      include: { payments: true },
    });
    if (!booking || booking.userId !== userId) {
      throw new HttpError("Repair booking not found.", 404);
    }
    if (booking.status === "CANCELLED") {
      throw new HttpError("Cannot submit payment for a cancelled repair.", 409);
    }
    if (booking.paymentStatus === "PAID") {
      throw new HttpError("This repair is already marked as paid.", 409);
    }

    if (input.mode === "PAY_AT_STORE") {
      const updated = await tx.repairBooking.update({
        where: { id: repairId },
        data: {
          paymentPreference: "PAY_AT_STORE",
          paymentRejectionReason: null,
          statusHistory: {
            create: {
              status: booking.status,
              note: "Customer selected Pay at Store",
              updatedById: userId,
            },
          },
        },
        include: {
          statusHistory: { orderBy: { createdAt: "asc" } },
          payments: { orderBy: { createdAt: "asc" } },
        },
      });
      return mapRepairRecord(updated);
    }

    const dupProofOnRepair = await tx.repairBooking.findFirst({
      where: {
        paymentProofUrl: input.screenshotUrl!,
        id: { not: repairId },
        paymentStatus: { in: ["PENDING_VERIFICATION", "PAID"] },
      },
      select: { id: true },
    });
    const dupProofOnOrder = await tx.payment.findFirst({
      where: { screenshotUrl: input.screenshotUrl!, status: { not: PaymentStatus.REJECTED } },
      select: { id: true },
    });
    if (dupProofOnRepair || dupProofOnOrder) {
      throw new HttpError("Please upload a fresh payment screenshot for this repair.", 409);
    }

    if (normalizedUtr) {
      const dupPayment = await tx.repairPayment.findFirst({
        where: { upiReference: normalizedUtr },
        select: { id: true },
      });
      const dupBooking = await tx.repairBooking.findFirst({
        where: { upiReference: normalizedUtr, id: { not: repairId }, paymentStatus: { in: ["PENDING_VERIFICATION", "PAID"] } },
        select: { id: true },
      });
      if (dupPayment || dupBooking) {
        throw new HttpError("This UTR / transaction reference is already used by another payment.", 409);
      }
    }

    const updated = await tx.repairBooking.update({
      where: { id: repairId },
      data: {
        paymentPreference: "ONLINE_UPI",
        paymentStatus: "PENDING_VERIFICATION",
        paymentProofUrl: input.screenshotUrl!,
        upiReference: normalizedUtr,
        paymentSubmittedAt: new Date(),
        paymentRejectionReason: null,
        statusHistory: {
          create: {
            status: booking.status,
            note: "Customer submitted online UPI payment proof for verification",
            updatedById: userId,
          },
        },
      },
      include: {
        statusHistory: { orderBy: { createdAt: "asc" } },
        payments: { orderBy: { createdAt: "asc" } },
      },
    });
    return mapRepairRecord(updated);
  });

  if (input.mode === "ONLINE_UPI") {
    void emitAdminNotification({
      category: "PAYMENT_PROOF",
      title: "Repair UPI proof submitted",
      message: `${result.referenceNumber} (${result.mobileBrand} ${result.deviceModel}) submitted online UPI payment proof.`,
      genericTitle: "Repair UPI Proof Submitted",
      genericBody: "A customer uploaded a repair UPI payment proof. Sign in to verify.",
      targetUrl: "/admin/repairs",
      referenceId: result.referenceNumber,
      dedupeKey: `repair-proof-${result.id}-${result.paymentSubmittedAt || Date.now()}`,
    });
  }

  return result;
}

export async function updateRepairAdmin(
  repairId: string,
  input: {
    status?: RepairBookingRecord["status"];
    diagnosisNotes?: string | null;
    workPerformed?: string | null;
    warrantyInfo?: string | null;
    rejectionReason?: string | null;
    expectedCompletionDate?: string | null;
    estimatedCost?: number | null;
    partsCost?: number | null;
    serviceCharge?: number | null;
    extraCharge?: number | null;
    discountAmount?: number | null;
    finalCost?: number | null;
    paymentRequested?: boolean;
    paymentAction?: "REQUEST_PAYMENT" | "VERIFY_ONLINE_UPI" | "REJECT_ONLINE_UPI" | "MARK_COLLECTED";
    paymentRejectionReason?: string | null;
    note?: string;
  },
  adminId: string
) {
  if (await isDatabaseAvailable()) {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "RepairBooking" WHERE "id" = ${repairId} FOR UPDATE`;
      const current = await tx.repairBooking.findUnique({
        where: { id: repairId },
        include: { payments: true },
      });
      if (!current) {
        throw new HttpError("Repair booking not found.", 404);
      }

      const nextStatus = (input.status ?? current.status) as RepairStatus;
      const partsCost = input.partsCost !== undefined ? input.partsCost : (current.partsCost ? Number(current.partsCost.toString()) : null);
      const serviceCharge = input.serviceCharge !== undefined ? input.serviceCharge : (current.serviceCharge ? Number(current.serviceCharge.toString()) : null);
      const extraCharge = input.extraCharge !== undefined ? input.extraCharge : (current.extraCharge ? Number(current.extraCharge.toString()) : null);
      const discountAmount = input.discountAmount !== undefined ? input.discountAmount : (current.discountAmount ? Number(current.discountAmount.toString()) : null);

      const hasBreakdown =
        input.partsCost !== undefined ||
        input.serviceCharge !== undefined ||
        input.extraCharge !== undefined ||
        input.discountAmount !== undefined;

      const computedTotal = hasBreakdown
        ? Math.max(0, (partsCost || 0) + (serviceCharge || 0) + (extraCharge || 0) - (discountAmount || 0))
        : undefined;

      const nextFinalCost = input.finalCost !== undefined
        ? input.finalCost
        : computedTotal !== undefined
          ? computedTotal
          : (current.finalCost ? Number(current.finalCost.toString()) : null);

      let nextPaymentStatus = current.paymentStatus;
      let nextPaymentRequested = input.paymentRequested ?? current.paymentRequested;
      let nextPaymentRequestedAt = current.paymentRequestedAt;
      let nextPaymentRejectionReason = input.paymentRejectionReason !== undefined
        ? input.paymentRejectionReason
        : current.paymentRejectionReason;
      let nextCollectedAt = current.collectedAt;
      let nextDeliveredAt = current.deliveredAt;

      if (input.paymentAction === "REQUEST_PAYMENT") {
        if (nextFinalCost == null || nextFinalCost <= 0) {
          throw new HttpError("Enter a valid final repair amount before requesting payment.", 400);
        }
        nextPaymentRequested = true;
        nextPaymentRequestedAt = new Date();
        if (nextPaymentStatus === "UNPAID" || nextPaymentStatus === "REJECTED") {
          nextPaymentStatus = "PAYMENT_REQUESTED";
        }
      }

      if (input.paymentAction === "VERIFY_ONLINE_UPI") {
        if (current.paymentStatus !== "PENDING_VERIFICATION" || !current.paymentProofUrl) {
          throw new HttpError("No pending online UPI payment proof to verify.", 409);
        }
        const paidSoFar = current.payments
          .filter((p) => p.kind === "ADVANCE" || p.kind === "BALANCE")
          .reduce((s, p) => s + Number(p.amount.toString()), 0) -
          current.payments
            .filter((p) => p.kind === "REFUND")
            .reduce((s, p) => s + Number(p.amount.toString()), 0);
        const due = Math.max(0, (nextFinalCost ?? 0) - paidSoFar);
        if (due <= 0) {
          throw new HttpError("No remaining balance is due on this repair.", 409);
        }

        const idempotencyKey = `repair-upi-${repairId}-${current.paymentSubmittedAt ? current.paymentSubmittedAt.getTime() : Date.now()}`;
        const existingPay = await tx.repairPayment.findUnique({ where: { idempotencyKey } });
        if (!existingPay) {
          await tx.repairPayment.create({
            data: {
              repairBookingId: repairId,
              idempotencyKey,
              amount: due,
              method: "UPI",
              kind: paidSoFar > 0 ? "BALANCE" : "ADVANCE",
              paymentLocation: "ONLINE",
              upiReference: current.upiReference,
              proofUrl: current.paymentProofUrl,
              receiptNumber: `RR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
              note: "Verified online UPI payment",
              recordedById: adminId,
            },
          });
        }
        const updatedPays = await tx.repairPayment.findMany({ where: { repairBookingId: repairId } });
        const advancePaid = updatedPays.filter((p) => p.kind === "ADVANCE").reduce((s, p) => s + Number(p.amount.toString()), 0);
        const balancePaid = updatedPays.filter((p) => p.kind === "BALANCE").reduce((s, p) => s + Number(p.amount.toString()), 0);
        await tx.repairBooking.update({ where: { id: repairId }, data: { advancePaid, balancePaid } });
        nextPaymentStatus = "PAID";
        nextPaymentRejectionReason = null;
      }

      if (input.paymentAction === "REJECT_ONLINE_UPI") {
        if (!input.paymentRejectionReason?.trim()) {
          throw new HttpError("Please provide a reason for rejecting the payment proof.", 400);
        }
        nextPaymentStatus = "REJECTED";
        nextPaymentRejectionReason = input.paymentRejectionReason.trim();
      }

      if (input.paymentAction === "MARK_COLLECTED" || (nextStatus === "COMPLETED" && current.status !== "COMPLETED")) {
        const now = new Date();
        nextCollectedAt = now;
        nextDeliveredAt = now;
      }

      const historyNote =
        input.note?.trim() ||
        (input.paymentAction === "REQUEST_PAYMENT"
          ? `Payment requested: ₹${nextFinalCost}`
          : input.paymentAction === "VERIFY_ONLINE_UPI"
            ? "Online UPI payment verified"
            : input.paymentAction === "REJECT_ONLINE_UPI"
              ? `Payment proof rejected: ${nextPaymentRejectionReason}`
              : input.paymentAction === "MARK_COLLECTED"
                ? "Device collected by customer"
                : `Updated to ${nextStatus.replace(/_/g, " ")}`);

      const updated = await tx.repairBooking.update({
        where: { id: repairId },
        data: {
          status: nextStatus,
          diagnosisNotes: input.diagnosisNotes !== undefined ? input.diagnosisNotes : undefined,
          workPerformed: input.workPerformed !== undefined ? input.workPerformed : undefined,
          warrantyInfo: input.warrantyInfo !== undefined ? input.warrantyInfo : undefined,
          rejectionReason: input.rejectionReason !== undefined ? input.rejectionReason : undefined,
          expectedCompletionDate:
            input.expectedCompletionDate === undefined
              ? undefined
              : input.expectedCompletionDate
                ? new Date(input.expectedCompletionDate)
                : null,
          estimatedCost: input.estimatedCost !== undefined ? input.estimatedCost : undefined,
          partsCost: input.partsCost !== undefined ? input.partsCost : undefined,
          serviceCharge: input.serviceCharge !== undefined ? input.serviceCharge : undefined,
          extraCharge: input.extraCharge !== undefined ? input.extraCharge : undefined,
          discountAmount: input.discountAmount !== undefined ? input.discountAmount : undefined,
          finalCost: nextFinalCost !== undefined ? nextFinalCost : undefined,
          paymentRequested: nextPaymentRequested,
          paymentRequestedAt: nextPaymentRequestedAt,
          paymentStatus: nextPaymentStatus,
          paymentRejectionReason: nextPaymentRejectionReason,
          collectedAt: nextCollectedAt,
          deliveredAt: nextDeliveredAt,
          statusHistory: {
            create: {
              status: nextStatus,
              note: historyNote,
              updatedById: adminId,
            },
          },
        },
        include: {
          statusHistory: { orderBy: { createdAt: "asc" } },
          payments: { orderBy: { createdAt: "asc" } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: input.paymentAction ? `REPAIR_${input.paymentAction}` : "REPAIR_UPDATED",
          entityType: "RepairBooking",
          entityId: repairId,
          details: {
            status: nextStatus,
            estimatedCost: input.estimatedCost,
            finalCost: nextFinalCost,
            paymentStatus: nextPaymentStatus,
          },
        },
      });

      return { updated, prevStatus: current.status, prevEstimate: current.estimatedCost };
    });

    const { updated, prevStatus, prevEstimate } = saved;
    const stamp = Date.now().toString();
    if (input.paymentAction === "REQUEST_PAYMENT") {
      notifyCustomer("PAYMENT_REQUESTED", updated.id, stamp);
    } else if (input.paymentAction === "VERIFY_ONLINE_UPI") {
      notifyCustomer("REPAIR_PAYMENT_VERIFIED", updated.id, stamp);
    } else if (input.paymentAction === "REJECT_ONLINE_UPI") {
      notifyCustomer("REPAIR_PAYMENT_REJECTED", updated.id, stamp);
    } else if (input.paymentAction === "MARK_COLLECTED" || (updated.status === "COMPLETED" && prevStatus !== "COMPLETED")) {
      notifyCustomer("DEVICE_COLLECTED", updated.id);
    } else if (updated.status !== prevStatus) {
      if (updated.status === "DEVICE_RECEIVED") notifyCustomer("DEVICE_RECEIVED", updated.id);
      else if (updated.status === "AWAITING_CUSTOMER_APPROVAL" || updated.status === "ESTIMATE_PROVIDED") notifyCustomer("ESTIMATE_UPDATED", updated.id, stamp);
      else if (updated.status === "REPAIR_IN_PROGRESS") notifyCustomer("REPAIR_ACCEPTED", updated.id);
      else if (updated.status === "READY_FOR_PICKUP") notifyCustomer("REPAIR_READY", updated.id);
      else if (updated.status === "CANCELLED") notifyCustomer("REPAIR_REJECTED", updated.id);
    } else if (input.estimatedCost !== undefined && String(input.estimatedCost) !== String(prevEstimate ?? "")) {
      notifyCustomer("ESTIMATE_UPDATED", updated.id, stamp);
    }

    return mapRepairRecord(updated);
  }

  return mutateLocalStore((db) => {
    const repair = db.repairs.find((r) => r.id === repairId);
    if (!repair) throw new Error("Repair booking not found.");
    const now = new Date().toISOString();
    if (input.status) repair.status = input.status;
    if (typeof input.diagnosisNotes === "string") repair.diagnosisNotes = input.diagnosisNotes;
    if (input.estimatedCost !== undefined) repair.estimatedCost = input.estimatedCost;
    if (input.finalCost !== undefined) repair.finalCost = input.finalCost;
    repair.statusHistory.push({
      id: `rh-${crypto.randomUUID().slice(0, 6)}`,
      status: repair.status,
      note: input.note || `Updated to ${repair.status.replace(/_/g, " ")}`,
      createdAt: now,
    });
    repair.updatedAt = now;
    return repair;
  });
}

export async function updateCustomizationAdmin(
  customizationId: string,
  status: CustomizationRecord["status"],
  adminId: string
) {
  if (await isDatabaseAvailable()) {
    await prisma.$transaction(async (tx) => {
      await tx.customization.update({
        where: { id: customizationId },
        data: { status: status as CustomizationStatus },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "CUSTOMIZATION_STATUS_UPDATED",
          entityType: "Customization",
          entityId: customizationId,
          details: { status },
        },
      });
    });
    return { ok: true };
  }

  return mutateLocalStore((db) => {
    const item = db.customizations.find((c) => c.id === customizationId);
    if (!item) throw new Error("Customization not found.");
    const now = new Date().toISOString();
    item.status = status;
    item.updatedAt = now;
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "CUSTOMIZATION_STATUS_UPDATED",
      entityType: "Customization",
      entityId: customizationId,
      details: { status },
      createdAt: now,
    });
    return { ok: true };
  });
}

export async function createCategoryAdmin(
  input: { name: string; description?: string; iconName?: string },
  adminId: string
): Promise<CategoryRecord> {
  const slug = slugify(input.name);
  if (await isDatabaseAvailable()) {
    const count = await prisma.category.count();
    const created = await prisma.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description || "",
        iconName: input.iconName || "Laptops",
        sortOrder: count + 1,
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: "CATEGORY_CREATED",
        entityType: "Category",
        entityId: created.id,
        details: { name: created.name },
      },
    });
    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description || "",
      iconName: created.iconName,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
    };
  }

  return mutateLocalStore((db) => {
    if (db.categories.some((c) => c.slug === slug)) {
      throw new Error("Category already exists.");
    }
    const created: CategoryRecord = {
      id: `cat-${crypto.randomUUID().slice(0, 6)}`,
      name: input.name,
      slug,
      description: input.description || "",
      iconName: input.iconName || "Laptops",
      sortOrder: db.categories.length + 1,
      isActive: true,
    };
    db.categories.push(created);
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "CATEGORY_CREATED",
      entityType: "Category",
      entityId: created.id,
      details: { name: created.name },
      createdAt: new Date().toISOString(),
    });
    return created;
  });
}

export async function createProductAdmin(
  input: {
    name: string;
    model: string;
    brand: string;
    categorySlug: string;
    description: string;
    sellingPrice: number;
    originalPrice?: number | null;
    warrantyInfo: string;
    stockQuantity: number;
    imageUrl: string;
    extraImages?: string[];
    isActive?: boolean;
    purchasePrice?: number | null;
    specifications: Record<string, string>;
    isFeatured?: boolean;
    isTrending?: boolean;
  },
  adminId: string
): Promise<ProductRecord> {
  const urls = [...new Set([input.imageUrl, ...(input.extraImages ?? [])])];
  const baseSlug = slugify(`${input.name}-${input.model}`);
  const slug = `${baseSlug}-${crypto.randomUUID().slice(0, 4)}`;

  if (await isDatabaseAvailable()) {
    const category = await prisma.category.findUnique({
      where: { slug: input.categorySlug },
    });
    if (!category) throw new Error("Selected category not found.");

    const brandSlug = slugify(input.brand);
    const brand = await prisma.brand.upsert({
      where: { slug: brandSlug },
      update: {},
      create: { name: input.brand, slug: brandSlug },
    });

    const created = await prisma.product.create({
      data: {
        isActive: input.isActive ?? true,
        purchasePrice: input.purchasePrice ?? null,
        name: input.name,
        slug,
        model: input.model,
        description: input.description,
        specifications: input.specifications,
        sellingPrice: input.sellingPrice,
        originalPrice: input.originalPrice ?? null,
        warrantyInfo: input.warrantyInfo,
        availabilityStatus: computeAvailability(input.stockQuantity, 5),
        isFeatured: Boolean(input.isFeatured),
        isTrending: Boolean(input.isTrending),
        categoryId: category.id,
        brandId: brand.id,
        images: { create: urls.map((url, sortOrder) => ({ url, altText: input.name, sortOrder })) },
        variants: {
          create: [
            {
              sku: `SKU-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
              name: "Standard",
              stockQuantity: input.stockQuantity,
            },
          ],
        },
        inventory: {
          create: {
            stockQuantity: input.stockQuantity,
            lowStockThreshold: 5,
            transactions: {
              create: {
                type: InventoryTransactionType.STOCK_IN,
                quantity: input.stockQuantity,
                balanceAfter: input.stockQuantity,
                reason: "New product added by admin",
                actorId: adminId,
              },
            },
          },
        },
      },
      include: {
        brand: true,
        category: true,
        images: true,
        variants: true,
        inventory: true,
        reviews: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: "PRODUCT_CREATED",
        entityType: "Product",
        entityId: created.id,
        details: { name: created.name },
      },
    });

    invalidateCatalogCache();
    return mapPrismaProduct(created);
  }

  return mutateLocalStore((db) => {
    const category = db.categories.find((c) => c.slug === input.categorySlug);
    if (!category) throw new Error("Selected category not found.");
    const now = new Date().toISOString();
    const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
    const product: ProductRecord = {
      id,
      name: input.name,
      slug,
      model: input.model,
      brand: input.brand,
      brandSlug: slugify(input.brand),
      category: category.name,
      categorySlug: category.slug,
      description: input.description,
      specifications: input.specifications,
      sellingPrice: input.sellingPrice,
      originalPrice: input.originalPrice ?? null,
      warrantyInfo: input.warrantyInfo,
      availabilityStatus: computeAvailability(input.stockQuantity, 5),
      stockQuantity: input.stockQuantity,
      lowStockThreshold: 5,
      isFeatured: Boolean(input.isFeatured),
      isTrending: Boolean(input.isTrending),
      isActive: input.isActive ?? true,
      images: urls.map(url => ({ id: crypto.randomUUID(), url, altText: input.name })),
      variants: [
        {
          id: `var-${crypto.randomUUID().slice(0, 6)}`,
          sku: `SKU-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
          name: "Standard",
          stockQuantity: input.stockQuantity,
        },
      ],
      reviews: [],
      rating: 0,
    };
    db.products.unshift(product);
    db.inventoryTransactions.unshift({
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      productId: id,
      productName: product.name,
      type: "STOCK_IN",
      quantity: input.stockQuantity,
      balanceAfter: input.stockQuantity,
      reason: "New product added by admin",
      createdAt: now,
    });
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: id,
      details: { name: product.name },
      createdAt: now,
    });
    return product;
  });
}

export async function deleteProductAdmin(productId: string, adminId: string) {
  if (await isDatabaseAvailable()) {
    await prisma.product.update({
      where: { id: productId },
      data: { isActive: false },
    });
    invalidateCatalogCache();
    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: "PRODUCT_ARCHIVED",
        entityType: "Product",
        entityId: productId,
      },
    });
    return { ok: true };
  }

  return mutateLocalStore((db) => {
    const prod = db.products.find((p) => p.id === productId);
    if (!prod) throw new Error("Product not found.");
    prod.isActive = false;
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: adminId,
      action: "PRODUCT_ARCHIVED",
      entityType: "Product",
      entityId: productId,
      details: { name: prod.name },
      createdAt: new Date().toISOString(),
    });
    return { ok: true };
  });
}

export async function getAdminFullState(scope: "all" | "orders" | "repairs" | "inventory" | "customers" | "products" = "all"): Promise<{
  kpis: {
    totalOrders: number;
    totalSales: number;
    pendingOrders: number;
    completedOrders: number;
    totalCustomers: number;
    lowStockProducts: number;
    pendingRepairs: number;
    pendingCustomizations: number;
  };
  products: ProductRecord[];
  categories: CategoryRecord[];
  orders: OrderRecord[];
  repairs: RepairBookingRecord[];
  customizations: CustomizationRecord[];
  customers: (UserSummaryRecord & { orderCount: number; repairCount: number; totalSpent: number })[];
  inventoryTransactions: InventoryTransactionRecord[];
  auditLogs: AuditLogRecord[];
}> {
  if (await isDatabaseAvailable()) {
    const [products, categories, orders, repairs, customizations, users, invTx, auditLogs, customerOrderStats, customerOrderSpent, customerRepairStats] =
      await Promise.all([
        scope !== "all" && scope !== "inventory" && scope !== "products" ? [] : listProducts({ includeInactive: true }),
        scope !== "all" && scope !== "products" ? [] : getCategories(),
        scope !== "all" && scope !== "orders" ? [] : prisma.order.findMany({
          where: { NOT: demoOrder },
          include: { items: true, payment: true, coupon: { select: { code: true } } },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
        scope !== "all" && scope !== "repairs" ? [] : prisma.repairBooking.findMany({
          where: { NOT: demoRepair },
          include: {
            statusHistory: { orderBy: { createdAt: "asc" } },
            payments: { orderBy: { createdAt: "asc" } },
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
        scope !== "all" ? [] : prisma.customization.findMany({
          include: { images: true },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        scope !== "all" && scope !== "customers" ? [] : prisma.user.findMany({
          where: { NOT: demoCustomer },
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            isActive: true,
            createdAt: true,
            role: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 300,
        }),
        scope !== "all" && scope !== "inventory" ? [] : prisma.inventoryTransaction.findMany({
          where: { inventory: { product: catalogFilter } },
          include: { inventory: { include: { product: { select: { name: true, id: true } } } } },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        scope !== "all" ? [] : prisma.auditLog.findMany({
          include: { actor: { select: { email: true } } },
          orderBy: { createdAt: "desc" },
          take: 40,
        }),
        scope !== "customers" ? [] : prisma.order.groupBy({
          by: ["userId"],
          where: { NOT: demoOrder, userId: { not: null } },
          _count: { _all: true },
        }),
        scope !== "customers" ? [] : prisma.order.groupBy({
          by: ["userId"],
          where: { NOT: demoOrder, userId: { not: null }, status: { not: "CANCELLED" } },
          _sum: { totalAmount: true },
        }),
        scope !== "customers" ? [] : prisma.repairBooking.groupBy({
          by: ["userId"],
          where: { NOT: demoRepair, userId: { not: null } },
          _count: { _all: true },
        }),
      ]);

    const mappedOrders: OrderRecord[] = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      userId: o.userId,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      customerPhone: o.customerPhone,
      fulfillmentType: o.fulfillmentType,
      shippingAddress: (o.shippingAddress as Record<string, string>) || null,
      status: o.status,
      subtotal: Number(o.subtotal.toString()),
      deliveryFee: Number(o.deliveryFee.toString()),
      discountAmount: Number(o.discountAmount.toString()),
      totalAmount: Number(o.totalAmount.toString()),
      couponCode: o.coupon?.code || null,
      cancellationReason: o.cancellationReason,
      stockDeducted: o.stockDeducted,
      stockRestored: o.stockRestored,
      items: o.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        variantId: i.variantId,
        customizationId: i.customizationId,
        productName: i.productName,
        variantLabel: i.variantLabel,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice.toString()),
        totalPrice: Number(i.totalPrice.toString()),
      })),
      payment: o.payment
        ? {
            id: o.payment.id,
            method: o.payment.method,
            status: o.payment.status,
            amount: Number(o.payment.amount.toString()),
            upiReference: o.payment.upiReference,
            screenshotUrl: o.payment.screenshotUrl,
            verifiedAt: o.payment.verifiedAt?.toISOString() || null,
            verificationNotes: o.payment.verificationNotes,
          }
        : null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    }));

    const mappedRepairs: RepairBookingRecord[] = repairs.map(mapRepairRecord);

    const mappedCustomizations: CustomizationRecord[] = customizations.map((c) => ({
      id: c.id,
      userId: c.userId,
      orderId: c.orderId,
      mobileBrand: c.mobileBrand,
      mobileModel: c.mobileModel,
      coverType: c.coverType,
      templateName: c.templateName,
      backgroundHex: c.backgroundHex,
      customText: c.customText,
      textColorHex: c.textColorHex,
      transformState: (c.transformState as CustomizationRecord["transformState"]) || {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
      instructions: c.instructions,
      unitPrice: Number(c.unitPrice.toString()),
      status: c.status,
      originalImageUrl: c.images[0]?.originalUrl || null,
      previewUrl: c.images[0]?.previewUrl || null,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    const orderCountMap = new Map<string, number>();
    const spentMap = new Map<string, number>();
    const repairCountMap = new Map<string, number>();

    if (scope === "customers") {
      for (const row of customerOrderStats) {
        if (row.userId) orderCountMap.set(row.userId, row._count._all);
      }
      for (const row of customerOrderSpent) {
        if (row.userId) spentMap.set(row.userId, Number(row._sum.totalAmount?.toString() || 0));
      }
      for (const row of customerRepairStats) {
        if (row.userId) repairCountMap.set(row.userId, row._count._all);
      }
    } else if (scope === "all") {
      for (const o of mappedOrders) {
        if (!o.userId) continue;
        orderCountMap.set(o.userId, (orderCountMap.get(o.userId) || 0) + 1);
        if (o.status !== "CANCELLED") {
          spentMap.set(o.userId, (spentMap.get(o.userId) || 0) + o.totalAmount);
        }
      }
      for (const r of mappedRepairs) {
        if (!r.userId) continue;
        repairCountMap.set(r.userId, (repairCountMap.get(r.userId) || 0) + 1);
      }
    }

    const customerUsers = users.filter((u) => u.role.name === "CUSTOMER");
    const customers = customerUsers.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      phone: u.phone,
      role: u.role.name,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      orderCount: orderCountMap.get(u.id) || 0,
      repairCount: repairCountMap.get(u.id) || 0,
      totalSpent: spentMap.get(u.id) || 0,
    }));

    return {
      kpis: {
        totalOrders: mappedOrders.length,
        totalSales: mappedOrders
          .filter((o) => o.status !== "CANCELLED")
          .reduce((sum, o) => sum + o.totalAmount, 0),
        pendingOrders: mappedOrders.filter((o) =>
          ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"].includes(o.status)
        ).length,
        completedOrders: mappedOrders.filter((o) => o.status === "DELIVERED").length,
        totalCustomers: customerUsers.length,
        lowStockProducts: products.filter((p) => p.stockQuantity <= p.lowStockThreshold).length,
        pendingRepairs: mappedRepairs.filter(
          (r) => !["COMPLETED", "CANCELLED"].includes(r.status)
        ).length,
        pendingCustomizations: mappedCustomizations.filter(
          (c) => !["DELIVERED", "CANCELLED"].includes(c.status)
        ).length,
      },
      products,
      categories,
      orders: mappedOrders,
      repairs: mappedRepairs,
      customizations: mappedCustomizations,
      customers,
      inventoryTransactions: invTx.map((t) => ({
        id: t.id,
        productId: t.inventory.productId,
        productName: t.inventory.product.name,
        type: t.type,
        quantity: t.quantity,
        balanceAfter: t.balanceAfter,
        reason: t.reason,
        referenceId: t.referenceId,
        createdAt: t.createdAt.toISOString(),
      })),
      auditLogs: auditLogs.map((a) => ({
        id: a.id,
        actorId: a.actorId,
        actorEmail: a.actor?.email || null,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        details: (a.details as Record<string, unknown>) || null,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  const db = await readLocalStore();
  const activeProducts = db.products;
  const customerUsers = db.users.filter((u) => u.role === "CUSTOMER");

  return {
    kpis: {
      totalOrders: db.orders.length,
      totalSales: db.orders
        .filter((o) => o.status !== "CANCELLED")
        .reduce((sum, o) => sum + o.totalAmount, 0),
      pendingOrders: db.orders.filter((o) =>
        ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"].includes(o.status)
      ).length,
      completedOrders: db.orders.filter((o) => o.status === "DELIVERED").length,
      totalCustomers: customerUsers.length,
      lowStockProducts: activeProducts.filter(
        (p) => p.stockQuantity <= p.lowStockThreshold
      ).length,
      pendingRepairs: db.repairs.filter(
        (r) => !["COMPLETED", "CANCELLED"].includes(r.status)
      ).length,
      pendingCustomizations: db.customizations.filter(
        (c) => !["DELIVERED", "CANCELLED"].includes(c.status)
      ).length,
    },
    products: activeProducts,
    categories: db.categories.filter((c) => c.isActive),
    orders: db.orders,
    repairs: db.repairs,
    customizations: db.customizations,
    customers: customerUsers.map((u) => {
      const userOrders = db.orders.filter((o) => o.userId === u.id);
      const userRepairs = db.repairs.filter((r) => r.userId === u.id);
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        phone: u.phone,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        orderCount: userOrders.length,
        repairCount: userRepairs.length,
        totalSpent: userOrders
          .filter((o) => o.status !== "CANCELLED")
          .reduce((sum, o) => sum + o.totalAmount, 0),
      };
    }),
    inventoryTransactions: db.inventoryTransactions.slice(0, 50),
    auditLogs: db.auditLogs.slice(0, 40),
  };
}
