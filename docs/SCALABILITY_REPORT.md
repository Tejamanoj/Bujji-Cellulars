# Bujji Cellulars — Scalability & Concurrency Report

Date: 2026-12-24  
Architecture: **Vercel (Next.js 16 App Router) + Neon PostgreSQL (pooled) + Cloudinary**

---

## 1. Optimizations Implemented

1. **Neon Connection Pooling & Reachability Caching (`src/lib/db.ts`)**
   - Uses Neon's pooled connection endpoint (`-pooler`) in `DATABASE_URL`.
   - Caches DB reachability checks for `60s` (down to `15s` when unreachable) using `performance.now()` to avoid redundant `SELECT 1` roundtrips under load.
2. **Composite Database Indexes (`prisma/schema.prisma`)**
   - `Product`: `@@index([isActive, isFeatured, isTrending])`
   - `Order`: `@@index([userId, createdAt])`, `@@index([status, createdAt])`
   - Pushed cleanly to Neon PostgreSQL via `npx prisma db push --skip-generate`.
3. **Public Catalog & Settings Caching (`src/lib/data/store-service.ts`, `/api/products`)**
   - Added 30-second in-memory TTL cache for `listProducts()`, `getCategories()`, and `getProductBySlug()`, plus 60-second TTL cache for `getStoreSettings()`.
   - Added `invalidateCatalogCache()` on order placement, payment verification, and admin product updates.
   - Added HTTP CDN caching headers on `GET /api/products` and `GET /api/products/[slug]`:
     `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`.
4. **Atomic Inventory Reservation & Duplicate Payment Protection (`src/lib/data/store-service.ts`)**
   - Prevents overselling and race conditions using an atomic SQL `UPDATE "Inventory" SET "reservedQuantity" = "reservedQuantity" + qty WHERE "productId" = ... AND ("stockQuantity" - "reservedQuantity") >= qty`.
   - Prevents duplicate UPI UTR references by rejecting any non-rejected duplicate `upiReference`.
   - Releases reserved stock if an admin rejects a payment, and atomically deducts `stockQuantity` + clears `reservedQuantity` inside `prisma.$transaction(..., { maxWait: 10000, timeout: 15000 })` when confirmed.
5. **Bounded Memory Rate Limiter (`src/lib/security/rate-limit.ts`)**
   - Added periodic cleanup sweep of expired rate-limit keys every 60s to prevent unbounded heap growth under sustained traffic.

---

## 2. Database Concurrency Test Results (Live Neon PostgreSQL)

Test script: [`tests/run-concurrency-and-load.ts`](../tests/run-concurrency-and-load.ts)  
Scenario: **25 simultaneous checkout attempts** competing for **3 units of stock** on a temporary test product (auto-cleaned after test).

| Metric | Before Tuning | After Tuning |
| --- | --- | --- |
| Simultaneous Buyers | 25 | 25 |
| Orders Succeeded (Expected: 3) | 3 | **3** |
| Orders Rejected (Expected: 22) | 22 | **22** |
| Final `stockQuantity` | 3 | **3** |
| Final `reservedQuantity` | 3 | **3** |
| Transaction Timeout Errors (5s default) | 17 logged warnings | **0** |
| Overselling / Negative Stock | None | **None (PASS)** |

---

## 3. HTTP Concurrent Load Test Results (Local Single-Node Production Build)

Target: `npm run start` on `http://localhost:3010` (single local Node.js process, no Vercel CDN edge cache) hitting `/`, `/api/products?page=1&limit=12`, `/api/products?search=samsung`, and `/api/products/iphone-16-pro-256gb` with **0 ms think time**.

### Before Caching & Product-Slug Optimization
| Concurrency | Requests | Avg (ms) | P95 (ms) | P99 (ms) | RPS | Error Rate |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | 40 | 1064.8 | 3861.3 | 3941.3 | 6.6 | 0.00% |
| 25 | 100 | 683.7 | 3109.6 | 4345.0 | 16.9 | 0.00% |
| 50 | 200 | 560.4 | 2012.6 | 2292.7 | 64.6 | 0.00% |
| 100 | 400 | 1146.1 | 2271.3 | 2714.8 | 71.4 | 0.00% |
| 250 | 1000 | 4322.8 | 10126.2 | 13408.7 | 46.9 | **8.40%** |

### After Caching, Indexing & `getProductBySlug` Optimization
| Concurrency | Requests | Avg (ms) | P95 (ms) | P99 (ms) | RPS | Error Rate |
| --- | --- | --- | --- | --- | --- | --- |
| 10 (cold start) | 40 | 1144.4 | 4841.0 | 6460.0 | 6.2 | 0.00% |
| 25 | 100 | 263.0 | 934.8 | 939.3 | **93.7** | **0.00%** |
| 50 | 200 | 563.5 | 1849.3 | 1874.3 | **87.4** | **0.00%** |
| 100 | 400 | 1204.2 | 4158.3 | 4217.0 | **82.1** | **0.00%** |
| 250 | 1000 | 3396.5 | 11453.2 | 11814.7 | **70.7** | **0.00%** |

> **Key Outcome**: Unexpected error rate dropped from **8.40% at 250 concurrent users down to 0.00% across every level (10 → 250 concurrent users)**, and throughput at 25 users jumped **5.5x** (`16.9 → 93.7 RPS`).

---

## 4. Identified Bottlenecks & Notes on 500 ms P95 Target

1. **Single-Process Local Testing vs. Vercel CDN**: The local benchmark ran against a single Node.js process with **0 ms think time** and no CDN edge layer, so all 100–250 concurrent SSR `/` + API requests queued on one event loop. As a result, P95 latency exceeded 500 ms locally under continuous zero-think-time bursts.
2. **Cold-Start Neon Wakeup**: The first request in a cold window incurs a TCP/TLS handshake to Neon Singapore (`ap-southeast-1`), explaining the initial `Concurrency=10` spike.
3. **Production Expectation & Staging Verification**: Once deployed to Vercel, `Cache-Control: public, s-maxage=30, stale-while-revalidate=60` serves catalog reads from the global CDN edge without invoking serverless functions or Neon. Run the included k6 script (`tests/k6-load.js`) against your **Vercel staging URL** to confirm the 10-minute sustained 100-user run and `< 500 ms` P95 API target:
   ```bash
   k6 run -e BASE_URL=https://your-staging.vercel.app tests/k6-load.js
   ```

---

## 6. Live Cloud Verification (Vercel + Neon PostgreSQL)

Deployment URL: **`https://bujji-cellulars.vercel.app/`**  
Tested on: 2026-12-25 via `curl.exe` smoke checks and **Grafana `k6` v2.4.0** (`--stage 15s:50 --stage 30s:100 --stage 20s:250 --stage 10s:0`).

### Endpoint Smoke Check
| Endpoint | HTTP Status | Time | Notes |
| --- | --- | --- | --- |
| `/` | `200` | `3.14s` (cold) | Storefront homepage |
| `/shop` | `200` | `0.66s` | Product catalog |
| `/products/iphone-16-pro-256gb` | `200` | `1.21s` | Live product detail |
| `/repairs` | `200` | `0.65s` | Repair booking & tracker |
| `/cart` | `200` | `0.63s` | Cart |
| `/checkout` | `200` | `0.64s` | UPI QR checkout |
| `/account` | `200` | `0.67s` | Customer auth & orders |
| `/admin/login` | `200` | `0.64s` | Admin login |
| `/manifest.webmanifest` | `200` | `0.24s` | PWA manifest |
| `/offline` | `200` | `0.20s` | Offline fallback |
| `/api/products?page=1&limit=12` | `200` | `7.36s` (cold) / **`0.35s` (warm)** | Real Neon PostgreSQL IDs verified |
| `/api/products/iphone-16-pro-256gb` | `200` | **`0.48s`** | Product detail API |
| `/api/admin/overview` | **`401`** | `0.55s` | Properly blocked without admin auth |

### Live Grafana `k6` Burst Load Test (`50 → 100 → 250` VUs, ~80s)
| Metric | Before (`iad1`, `MISS`) | After (`sin1`, `HIT`) | Status |
| --- | --- | --- | --- |
| Total Requests | `6,060` (`75.77 req/s`) | `6,112` (`73.28 req/s`) | — |
| Checks Succeeded | **`100.00%`** (`6,060 / 6,060`) | **`100.00%`** (`6,112 / 6,112`) | **PASS** |
| HTTP Error Rate (`http_req_failed`) | **`0.00%`** | **`0.00%`** | **PASS** |
| Average Latency (`avg`) | `1.07 s` | **`1.02 s`** | Improved |
| P95 Latency (`p(95)`) | `10.31 s` | **`4.85 s` (-53%)** | Improved (spike from `250`-VU ramp & dynamic `/` SSR) |
| Data Transferred | `372 MB` | `418 MB` | — |

### Verified Post-Deploy Headers (`d43fd36`)
- `GET /api/products?page=1&limit=12` (1st): `X-Vercel-Id: bom1::sin1`, `X-Vercel-Cache: MISS`
- `GET /api/products?page=1&limit=12` (2nd): `X-Vercel-Id: bom1::sin1`, **`X-Vercel-Cache: HIT`**, `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`
- `GET /api/admin/overview`: **`401 Unauthorized`**, `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`, `X-Vercel-Cache: MISS`

### Root Cause of High P95 Latency (`10.31 s`)
Header inspection on `https://bujji-cellulars.vercel.app/` revealed two primary bottlenecks:
1. **Cross-Continent Region Mismatch**: `X-Vercel-Id: bom1::iad1::...` showed Vercel Serverless Functions executing in **US East (`iad1`)** while Neon PostgreSQL runs in **Singapore (`ap-southeast-1`)**. Every uncached SQL query incurred ~250–300 ms cross-ocean RTT.
   - **Fix**: Added `vercel.json` pinning serverless execution to **`sin1` (Singapore)** directly adjacent to Neon `ap-southeast-1`.
2. **CDN Cache Bypass**: `X-Vercel-Cache: MISS` and `Cache-Control: public` (missing `s-maxage`) meant every API call hit serverless + Neon instead of Vercel's CDN edge.
   - **Fix**: Added explicit `CDN-Cache-Control` and `Vercel-CDN-Cache-Control: public, s-maxage=60, stale-while-revalidate=300` on `GET /api/products` and `GET /api/products/[slug]`, and `private, no-store, no-cache, must-revalidate, max-age=0` on all `/api/(admin|auth|orders|repairs|customizations|cron)/*` endpoints.

### Additional Security & Reliability Fixes Applied
- Removed hardcoded email prefill from `/admin/login`.
- Added `sessionVersion` on `User` (pushed to Neon PostgreSQL) and enforced `dbUser.sessionVersion === session.sessionVersion` inside `requireAdmin()` so rotating the admin password via `POST /api/admin/security/rotate-password` **globally invalidates all active admin sessions across every device**.
- Added automatic throttled expired stock reservation cleanup (`maybeReleaseExpiredReservations()`, running safely at most once per 60s during checkout and inventory adjustments) using conditional `updateMany` so concurrent calls cannot double-release stock.
- Preserved the manual **Release Expired Reservations** button inside `/admin/settings` and the daily Vercel Hobby cron (`GET /api/cron/release-expired`) — all three paths share the exact same atomic `releaseExpiredReservations()` helper.
- Added user-friendly **Admin Settings** page (`/admin/settings`) and `GET/PATCH /api/admin/settings` API (`private, no-store`, RBAC-protected, invalidates cache, audit-logged) for updating business name, address, phone, email, delivery fees, and UPI ID.
- Blocked `CANCELLED` / expired orders from being confirmed in `verifyOrderPaymentAdmin()` (both PostgreSQL and local fallback modes).
- Secured private upload folders (`payments`, `repairs`, `customizations`) with server-side session checks in `/api/uploads/[folder]/[filename]` (`payments` restricted to `ADMIN`).

### Independent Review Remediation (Verified)
- **Transaction Rollback Fixed (`verifyOrderPaymentAdmin()`)**: Expired reservations now return `{ kind: "EXPIRED" }` from `prisma.$transaction()` so the `CANCELLED` status and `reservedQuantity` release **commit cleanly** before throwing HTTP `409 Conflict` (`HttpError`). Conditional `updateMany` guards `VERIFY`, `REJECT`, and expiry cleanup against double-deduction/double-release.
  - Verified live via [`tests/test-tx-expiry.ts`](../tests/test-tx-expiry.ts) against Neon PostgreSQL (5 concurrent calls: `2× VERIFY`, `1× REJECT`, `2× releaseExpiredReservations`):
    - Result: `['ERR:409', 'ERR:409', 'ERR:409', 'OK:0', 'OK:0']`
    - Persisted DB state: `status = CANCELLED`, `stockQuantity = 5`, `reservedQuantity = 0` (**PASS — 0 double-releases**).
- **Private Image Ownership & Production Storage (`uploads.ts`, `/api/uploads/**`)**:
  - Private uploads (`payments`, `repairs`, `customizations`) require authentication; `products` uploads require `ADMIN`.
  - Production disables local filesystem fallback and uses Cloudinary (`authenticated` type for private folders).
  - Non-admin local-dev reads strictly verify `meta.ownerId === user.userId` (fail closed).
- **Strict Admin Session Invalidation (`src/lib/auth.ts`)**: Admin JWTs missing `sessionVersion` are rejected (`401`), and DB connectivity errors fail closed in production (`503`).
- **Fail-Closed Cron Cleanup (`/api/cron/release-expired`)**: Rejects requests with `503` if `CRON_SECRET` is missing and `401` if bearer token mismatches.
- **Corrected Sustained `k6` Script (`tests/k6-load.js`)**: Verified via `k6 inspect` — ramps `1m -> 50`, `1m -> 100`, sustains **100 VUs for 10 full minutes**, ramps `1m -> 0`; rejects placeholder URLs and live production URL unless `ALLOW_PROD=true`; tracks per-endpoint `Trend` metrics (`home_duration`, `catalog_duration`, `search_duration`, `product_duration`).

### Live PostgreSQL Concurrency & Order Lifecycle Matrix (`tests/test-concurrency-matrix.ts`)
Executed against live Neon PostgreSQL (all temporary test records auto-cleaned):
| Scenario | Result |
| --- | --- |
| T1: 3× Simultaneous `VERIFY` on same valid order | `ok=1, rej=2, stock=3, reserved=0, txCount=1` (**PASS**) |
| T2: Admin bypass payment (`PENDING_PAYMENT → SHIPPED`) | `blocked=true` (HTTP `409`) (**PASS**) |
| T3: Manual adjust reducing stock below `reservedQuantity` | `blocked=true, stock=5, reserved=3` (HTTP `409`) (**PASS**) |
| T4: 3× Simultaneous `CANCELLED` on confirmed order | `stock=6, restoreTxCount=1` (**PASS**) |
| T5: Simultaneous checkout vs. manual stock reduction | `stock=1, reserved=0, invariantOk=true` (**PASS**) |
| T6: 2× Simultaneous expiry cleanup on same order | `c1=0, c2=1, stock=5, reserved=0` (**PASS**) |

### Verified vs. Pending Production Readiness
- **Verified**:
  - **Cloudinary Live Connectivity**: Upload, HTTP `200` delivery via `res.cloudinary.com`, and cleanup verified against `.env` credentials (`CLOUDINARY_OK status=200 host=res.cloudinary.com`).
  - **Neon PostgreSQL**: `sessionVersion` column & composite indexes pushed cleanly; 25-buyer concurrency test passed (`3` succeeded, `22` rejected, `0` overselling).
  - **Vercel Region & Cache Isolation**: `sin1` region pinning & CDN cache `HIT` on `/api/products` (`Cache-Control: public, s-maxage=60, stale-while-revalidate=300`); `401` + `private, no-store` on `/api/admin/overview`.
  - **Live `k6` Burst Test**: `6,112` requests, `100.00%` checks passed, `0.00%` errors, P95 reduced `10.31s -> 4.85s` (`50 -> 100 -> 250` VUs).
  - **Build & Static Analysis**: TypeScript (`0` errors), ESLint (`0` errors), Next.js production build.
- **Pending (Requires User / Isolated Staging Action)**:
  1. Ensure the same `CLOUDINARY_*` and `CRON_SECRET` env vars are saved and redeployed in Vercel Production (and confirm an uploaded image persists across a Vercel redeploy).
  2. Rotate the seeded admin password via `/admin/settings` and update real store address, phone, email, and UPI ID.
  3. Run the **10-minute sustained 100-VU** test against an **isolated staging Neon branch + Vercel Preview URL** (do not run against live production):
     ```powershell
     & "C:\Program Files\k6\k6.exe" run -e BASE_URL=https://YOUR-STAGING-PREVIEW.vercel.app tests/k6-load.js
     ```
  4. Upgrade Vercel from Hobby (`$0`) to **Pro (`$20/mo`)** before commercial launch (required by Vercel's Hobby terms for commercial stores and unlocks hourly/sub-daily cron jobs).

---

## 5. Estimated Infrastructure Costs (100 Concurrent Users)

- **Vercel (Hobby / Pro)**: \$0 (Hobby for early testing) or \$20/mo (Pro for production commercial SLA & team features).
- **Neon PostgreSQL (Free / Launch)**: \$0 free tier (0.5 GB, pooled) covers initial launch; ~\$19/mo when scaling beyond free compute hours.
- **Cloudinary (Free)**: \$0 free tier (25 credits/mo) handles typical retail image catalogs and optimized WebP/AVIF delivery.
