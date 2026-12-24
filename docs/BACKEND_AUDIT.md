# Backend Audit Report

## Overview

All backend route handlers reside under `src/app/api/` and validate inputs with Zod (`src/lib/validations/schemas.ts`).

## Key Findings & Controls

1. **Authorization**:
   - Every `/api/admin/*` endpoint enforces `requireAdmin()` on the server.
   - Customer order cancellation (`/api/orders/[id]/cancel`) verifies `order.userId === user.userId` before updating.
2. **Inventory & Order Transactions**:
   - Order placement does **not** deduct stock until an admin explicitly verifies the UPI UTR in `/api/admin/orders/[id]/verify-payment`.
   - Payment verification and eligible cancellation stock restoration run inside `prisma.$transaction(...)` (or serialized `mutateLocalStore` in local fallback mode) to prevent overselling.
3. **Rate Limiting**:
   - In-memory sliding window rate limiting (`src/lib/security/rate-limit.ts`) protects `/api/auth/login`, `/api/auth/register`, `/api/uploads`, `/api/orders`, `/api/repairs`, and `/api/admin/catalog/import-url`.
4. **SSRF & Upload Safety**:
   - URL importer (`src/app/api/admin/catalog/import-url/route.ts`) validates protocol, hostname, and resolved DNS IPs via `validateSafeExternalUrl()`.
   - Image uploads verify file magic bytes before saving to Cloudinary or `.data/uploads/`.
