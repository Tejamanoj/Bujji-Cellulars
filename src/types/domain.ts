export type RoleType = "CUSTOMER" | "ADMIN" | "SHOP_OWNER" | "SUPER_ADMIN";

export type FulfillmentType = "HOME_DELIVERY" | "STORE_PICKUP";

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PROCESSING"
  | "PACKED"
  | "SHIPPED"
  | "READY_FOR_PICKUP"
  | "DELIVERED"
  | "CANCELLATION_REQUESTED"
  | "CANCELLED";

export type PaymentMethod = "UPI_QR" | "CASH_ON_DELIVERY" | "RAZORPAY";

export type PaymentStatus =
  | "AWAITING_PAYMENT"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "UNDER_INVESTIGATION"
  | "REJECTED"
  | "FAILED"
  | "REFUND_REQUIRED"
  | "REFUNDED"
  | "COD_PENDING"
  | "CASH_COLLECTED";

export interface PaymentHistoryEntry {
  status: string;
  note: string;
  actorId?: string | null;
  at: string;
}

export type RepairCategory =
  | "DISPLAY_REPLACEMENT"
  | "BATTERY_REPLACEMENT"
  | "CHARGING_PORT_REPAIR"
  | "SPEAKER_PROBLEMS"
  | "CAMERA_PROBLEMS"
  | "SOFTWARE_ISSUES"
  | "WATER_DAMAGE"
  | "OTHER_ISSUES";

export type RepairStatus =
  | "BOOKING_RECEIVED"
  | "DEVICE_RECEIVED"
  | "DIAGNOSIS_IN_PROGRESS"
  | "ESTIMATE_PROVIDED"
  | "AWAITING_CUSTOMER_APPROVAL"
  | "REPAIR_IN_PROGRESS"
  | "READY_FOR_PICKUP"
  | "COMPLETED"
  | "CANCELLED";

export type CustomizationStatus =
  | "PENDING"
  | "APPROVED"
  | "IN_PRODUCTION"
  | "READY_FOR_DISPATCH"
  | "DELIVERED"
  | "CANCELLED";

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconName: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariantRecord {
  id: string;
  sku: string;
  name: string;
  colorName?: string | null;
  colorHex?: string | null;
  storageOrSpec?: string | null;
  priceOverride?: number | null;
  stockQuantity: number;
}

export interface ProductReviewRecord {
  id: string;
  author: string;
  rating: number;
  title?: string | null;
  comment: string;
  createdAt: string;
}

export interface ProductRecord {
  reservedQuantity?: number;
  isDemo?: boolean;
  id: string;
  name: string;
  slug: string;
  model: string;
  brand: string;
  brandSlug: string;
  category: string;
  categorySlug: string;
  description: string;
  specifications: Record<string, string>;
  sellingPrice: number;
  originalPrice?: number | null;
  warrantyInfo: string;
  availabilityStatus: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  stockQuantity: number;
  lowStockThreshold: number;
  isFeatured: boolean;
  isTrending: boolean;
  isActive: boolean;
  images: { id: string; url: string; altText?: string | null }[];
  variants: ProductVariantRecord[];
  reviews: ProductReviewRecord[];
  rating: number;
}

export interface CouponRecord {
  id: string;
  code: string;
  description: string;
  discountType: "FLAT" | "PERCENT";
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number | null;
  isActive: boolean;
}

export interface OrderItemRecord {
  id: string;
  productId?: string | null;
  variantId?: string | null;
  customizationId?: string | null;
  productName: string;
  variantLabel?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  shippingAddress?: Record<string, string> | null;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  codFee?: number;
  discountAmount: number;
  totalAmount: number;
  paymentUpiId?: string | null;
  paymentUpiName?: string | null;
  couponCode?: string | null;
  cancellationReason?: string | null;
  stockDeducted: boolean;
  stockRestored: boolean;
  items: OrderItemRecord[];
  payment?: {
    id: string;
    method: PaymentMethod;
    status: PaymentStatus;
    amount: number;
    upiReference?: string | null;
    screenshotUrl?: string | null;
    submittedAt?: string | null;
    rejectionReason?: string | null;
    refundReason?: string | null;
    refundAmount?: number | null;
    refundReference?: string | null;
    refundedAt?: string | null;
    history?: PaymentHistoryEntry[];
    verifiedAt?: string | null;
    verificationNotes?: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepairStatusHistoryRecord {
  id: string;
  status: RepairStatus;
  note?: string | null;
  createdByUserId?: string | null;
  createdAt: string;
}

export type RepairPaymentMethod = "CASH" | "UPI" | "CARD_AT_STORE" | "OTHER";
export type RepairPaymentKind = "ADVANCE" | "BALANCE" | "FULL" | "REFUND";
export type RepairPaymentStatus =
  | "UNPAID"
  | "PAYMENT_REQUESTED"
  | "PENDING_VERIFICATION"
  | "PARTIALLY_PAID"
  | "PAID"
  | "REJECTED"
  | "REFUNDED";

export interface RepairPaymentRecord {
  id: string;
  repairId: string;
  amount: number;
  method: RepairPaymentMethod;
  kind: RepairPaymentKind;
  paymentLocation?: string | null;
  upiReference?: string | null;
  proofUrl?: string | null;
  receiptNumber?: string | null;
  note?: string | null;
  recordedByUserId?: string | null;
  createdAt: string;
}

export interface RepairBookingRecord {
  id: string;
  referenceNumber: string;
  userId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  mobileBrand: string;
  deviceModel: string;
  repairCategory: RepairCategory;
  issueDescription: string;
  imageUrls: string[];
  preferredDate: string;
  expectedCompletionDate?: string | null;
  status: RepairStatus;
  diagnosisNotes?: string | null;
  workPerformed?: string | null;
  warrantyInfo?: string | null;
  rejectionReason?: string | null;
  estimatedCost?: number | null;
  partsCost?: number | null;
  serviceCharge?: number | null;
  extraCharge?: number | null;
  discountAmount?: number | null;
  finalCost?: number | null;
  customerApproved: boolean;
  paymentRequested?: boolean;
  paymentRequestedAt?: string | null;
  paymentPreference?: string | null;
  paymentStatus?: RepairPaymentStatus;
  upiReference?: string | null;
  paymentProofUrl?: string | null;
  paymentSubmittedAt?: string | null;
  paymentRejectionReason?: string | null;
  collectedAt?: string | null;
  paidAmount?: number;
  remainingBalance?: number;
  payments?: RepairPaymentRecord[];
  statusHistory: RepairStatusHistoryRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomizationRecord {
  id: string;
  userId?: string | null;
  orderId?: string | null;
  mobileBrand: string;
  mobileModel: string;
  coverType: string;
  templateName?: string | null;
  backgroundHex: string;
  customText?: string | null;
  textColorHex: string;
  transformState: {
    x: number;
    y: number;
    scale: number;
    rotation: number;
  };
  instructions?: string | null;
  unitPrice: number;
  status: CustomizationStatus;
  originalImageUrl?: string | null;
  previewUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryTransactionRecord {
  id: string;
  productId: string;
  productName: string;
  type:
    | "STOCK_IN"
    | "MANUAL_ADJUSTMENT"
    | "ORDER_CONFIRMATION_DEDUCTION"
    | "CANCELLATION_RESTORATION";
  quantity: number;
  balanceAfter: number;
  reason: string;
  referenceId?: string | null;
  createdAt: string;
}

export interface StoreSettingsRecord {
  storeName: string;
  upiId: string;
  upiDisplayName: string;
  upiEnabled?: boolean;
  codEnabled?: boolean;
  paymentInstructions?: string | null;
  maxCodAmount?: number;
  codFee?: number;
  codEligibleLocations?: string | null;
  instagramUrl?: string | null;
  instagramEnabled?: boolean;
  facebookUrl?: string | null;
  facebookEnabled?: boolean;
  youtubeUrl?: string | null;
  youtubeEnabled?: boolean;
  freeDeliveryAbove: number;
  standardDeliveryFee: number;
  storeAddress: string;
  storePhone: string;
  storeEmail: string;
}

export interface UserSummaryRecord {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: RoleType;
  isActive: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown> | null;
  createdAt: string;
}
