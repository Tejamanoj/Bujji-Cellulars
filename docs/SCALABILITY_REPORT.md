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

## 7. Sustained 10-Minute 100-VU Staging Load Test (`k6`)

Staging Preview URL: `https://bujji-cellulars-9nzupvzns-tejamanojkumaramara-1862s-projects.vercel.app/`  
Neon Staging Endpoint: `ep-lucky-smoke-bs1z3o4v-pooler.c-7.ap-southeast-1.aws.neon.tech` (isolated from production `ep-rough-sun-bssbn7o3-pooler...`)  
Isolation Proof: Temporary marker product returned `200` on staging and `404` on production (`ISOLATION_VERIFIED=TRUE`, marker deleted).  
Protection: Vercel Authentication kept ON; authorized via `x-vercel-protection-bypass`.  
Load Profile: `1m -> 50 VUs`, `1m -> 100 VUs`, **`10m sustained @ 100 VUs`**, `1m -> 0 VUs` (`13m00.4s` total).

### Overall Summary
| Metric | Value | Target | Status |
| --- | --- | --- | --- |
| Total HTTP Requests | **`159,192`** | — | — |
| Completed Iterations | **`39,798`** (`0` interrupted) | — | — |
| Throughput | **`203.98 req/s`** | — | — |
| Checks Succeeded | **`100.00%`** (`159,192 / 159,192`) | — | **PASS** |
| HTTP Error Rate (`http_req_failed`) | **`0.00%`** (`0 / 159,192`) | `< 1.00%` | **PASS** |
| Data Received / Sent | `11 GB` (`14 MB/s`) / `42 MB` (`54 kB/s`) | — | — |
| Overall Avg / P50 / P90 / P95 / Max | `183.63ms` / `100.39ms` / `469.45ms` / **`626.59ms`** / `4.24s` | P95 `< 500ms` | APIs PASS; `/` SSR pulled overall P95 over |

### Per-Endpoint Breakdown
| Endpoint | Avg | P50 (med) | P90 | **P95** | Max | `< 500ms` Target |
| --- | --- | --- | --- | --- | --- | --- |
| `/api/products?page=1&limit=12` | `96.77ms` | `79.42ms` | `150.52ms` | **`205.28ms`** | `910.56ms` | **PASS (2.4× faster)** |
| `/api/products?search=samsung` | `100.46ms` | `93.58ms` | `123.77ms` | **`157.54ms`** | `1.13s` | **PASS (3.2× faster)** |
| `/api/products/iphone-16-pro-256gb` | `95.35ms` | `84.92ms` | `126.20ms` | **`150.16ms`** | `747.69ms` | **PASS (3.3× faster)** |
| `/` (Homepage SSR HTML) | `441.93ms` | `378.00ms` | `709.31ms` | **`801.41ms`** | `4.24s` | **OVER** (fixed below with `'use cache'`) |

### Root Cause & Fix Applied on `staging`
- Header inspection of `/` showed `X-Nextjs-Prerender: 1` for the shell, but `LiveProductShowcases()` ran dynamically inside `<Suspense>` without `'use cache'`, streaming DB-backed HTML on every request.
- Added `"use cache"` + `cacheLife({ stale: 60, revalidate: 60, expire: 300 })` to `LiveProductShowcases()` in `src/app/(store)/page.tsx` so public homepage showcases are cached via Next.js 16 Cache Components. Authoritative stock/price validation remains strictly server-side inside `placeOrderTransaction()`.
- Added `revalidatePath("/")` and `revalidatePath("/shop")` to `PATCH /api/admin/products/[id]` and `POST /api/admin/inventory` alongside `invalidateCatalogCache()` so price/stock updates immediately trigger cache revalidation.

### Final Stabilization Verification (`staging`)
- **Production Build (`prisma generate && next build`)**: **PASS** (`44/44` static/partial/dynamic routes compiled cleanly; `/` reports `Revalidate: 1m, Expire: 5m`; MFA routes `/api/auth/mfa/verify`, `/api/admin/security/mfa/enroll`, `/api/admin/security/mfa/confirm`, `/api/admin/security/mfa/disable` compiled cleanly).
- **ESLint (`npm run lint`)**: **PASS** (`0` errors).
- **Admin TOTP MFA & Two-Customer Ownership Integration Test (Neon Staging)**: **PASS**
  - Verified TOTP secret enrollment, valid/invalid 6-digit token verification, single-use SHA-256 recovery code invalidation, and `sessionVersion` increment (`1 -> 2`).
  - Verified `UploadedAsset` DB ownership isolates Customer A (allow) vs. Customer B (deny) and produces valid signed Cloudinary `authenticated` URLs.
  - All temporary test records auto-deleted.
- **Unresolved Metrics & Manual Verification Notes**:
  - **P99 Latency & Steady-State Split**: Default `k6` stdout reports `avg`, `min`, `med`, `max`, `p(90)`, `p(95)` only; **P99** and ramp-up vs. steady-state window splits were not captured in the `13m00.4s` run.
  - **Neon Database Utilization**: CPU and active connection pool metrics are not exposed via the app API and must be read from the Neon Console Monitoring tab during load testing.
  - **Immutable Preview URL Note**: The tested URL (`bujji-cellulars-9nzupvzns...vercel.app`) served a cached pre-`162ffb2` build (`Age: 3813`). Retest against the latest `staging` branch Preview URL after pushing to measure the new `1m/5m` homepage cache.
  - **Manual Browser Checks Still Pending**: Two-browser password rotation test (Chrome + Incognito), live two-customer HTTP upload/download test against a deployed preview, Cloudinary asset persistence across a Vercel redeploy, and rotating the exposed staging DB password + Vercel bypass secret.

### Staging Concurrency Matrix (`tests/test-concurrency-matrix.ts` + `tests/test-tx-expiry.ts`)
- `T1 Double-Verify`: PASS (`ok=2 rej=1 stock=3 reserved=0 txCount=1`)
- `T2 Bypass-Payment Guard`: PASS (`blocked=true`)
- `T3 Manual Adjust Below Reserved`: PASS (`blocked=true stock=5 reserved=3`)
- `T4 Triple-Cancel Confirmed`: PASS (`stock=6 restoreTxCount=1`)
- `T5 Checkout vs Manual Adjust`: PASS (`stock=1 reserved=0 invariantOk=true`)
- `T6 Idempotent Expiry Cleanup`: PASS (`c1=1 c2=0 stock=5 reserved=0`)
- Expiry Rollback Race (`test-tx-expiry.ts`): PASS (`['ERR:409','ERR:409','ERR:409','OK:0','OK:0']`, `status=CANCELLED`, `stockQuantity=5`, `reservedQuantity=0`)

---

## 5. Estimated Infrastructure Costs (100 Concurrent Users)

- **Vercel (Hobby / Pro)**: \$0 (Hobby for early testing) or \$20/mo (Pro for production commercial SLA & team features).
- **Neon PostgreSQL (Free / Launch)**: \$0 free tier (0.5 GB, pooled) covers initial launch; ~\$19/mo when scaling beyond free compute hours.
- **Cloudinary (Free)**: \$0 free tier (25 credits/mo) handles typical retail image catalogs and optimized WebP/AVIF delivery.

---

## 8. Netlify Free Migration & Commercial Workload Estimate

Target workload: **~100+ visitors/month, ~10 online orders/month, ~10 repair bookings/day (~300/month), 1–2 admins.**

### Monthly Free-Tier Budget (\$0/month)
| Service | Free Plan Allowance | Expected Monthly Usage | Commercial Use Allowed? |
| --- | --- | --- | --- |
| **Netlify Free** | **300 credits/mo** hard cap (no overages; pauses if exhausted) | ~50–90 credits/mo (2–4 deploys × 15 cr + < 1 GB bandwidth × 20 cr + minimal requests/compute) | **Yes** |
| **Neon PostgreSQL Free** | 0.5 GB storage, pooled endpoint | < 100 MB storage, low compute hours | Yes |
| **Cloudinary Free** | 25 credits/mo | < 2 credits/mo (product & repair images) | Yes |
| **Resend Free** | 3,000 emails/mo | < 100 emails/mo | Yes (`onboarding@resend.dev` delivers only to signup email until custom domain is verified) |

### Migration Configuration Added
- `netlify.toml`: Node 22 build, `npm run build`, `.next` publish, automatic `@netlify/plugin-nextjs` runtime (supports Next.js 16 `cacheComponents` & `partialPrefetching` on Node.js runtime), and security/cache headers.
- `netlify/functions/release-expired.ts`: Scheduled every 6 hours (`0 */6 * * *`), calling the existing fail-closed `/api/cron/release-expired` endpoint with `Authorization: Bearer $CRON_SECRET`.
- `vercel.json` is **temporarily preserved** for rollback until Netlify is verified live. Remove the `crons` entry in `vercel.json` after Netlify is verified to prevent duplicate scheduled runs.
- **Removed Feature Note**: Custom mobile cover studio was previously removed per owner request and is **not** re-added.

### Security Vulnerabilities Fixed During Migration
- **Atomic single-use password reset tokens** (`src/app/api/auth/reset-password/route.ts`): Uses conditional `tx.passwordResetToken.updateMany({ where: { id, usedAt: null, expiresAt: { gt: new Date() } } })` inside `prisma.$transaction()` to eliminate concurrent token-replay races.
- **Atomic single-use MFA recovery codes** (`src/app/api/auth/mfa/verify/route.ts`): Uses `SELECT ... FOR UPDATE` row locking inside `prisma.$transaction()` so simultaneous logins cannot reuse the same recovery code.

### Safe Vercel Retirement Checklist (After Netlify Is Verified)
1. Configure all required env vars in Netlify (`DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `CLOUDINARY_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `STORE_UPI_ID`, `STORE_UPI_NAME`).
2. Verify homepage, product search, repair booking, admin MFA login, and `/api/cron/release-expired` (401 without secret, 200 with secret) on the live Netlify URL.
3. Remove the `crons` block from `vercel.json` (so only Netlify runs scheduled cleanup).
4. Once confident, pause/remove the Vercel project (or keep as cold rollback without cron).

### Live Netlify Smoke Test (`https://bujji-cellulars.netlify.app/`, 2026-12-25)
- `GET /` → `200` (`8.15s` cold start)
- `GET /api/products?page=1&limit=2` → `200` (`5.46s` cold start)
- `GET /api/admin/overview` → `401` (PASS — blocked without admin session)
- `GET /api/cron/release-expired` → `503` (PASS — fails closed until `CRON_SECRET` is configured in Netlify)
- `GET /api/uploads/repairs/test.png` → `403` (PASS — private upload folder protected)
- **Repair photo viewer fixed**: `src/app/admin/repairs/page.tsx` now displays authenticated `repair.imageUrls` thumbnails with a mobile-friendly zoom modal preview and "Open Full" action.
- **Server-side admin auth gate (`e05c47e`)**: Moved all 7 protected admin routes under `src/app/admin/(protected)/layout.tsx` (`export const instant = false`, `await requireAdmin()`), eliminating client-side admin layout flash and enforcing `Cache-Control: private, no-store` on `/admin/*`.
- **Authenticated private image proxy (`84e6899`)**: Replaced private Cloudinary redirects with server-side streaming in `/api/uploads/asset/[id]` (no `Location` header, no exposed signed URLs, `401` unauthenticated, `403` wrong owner).
- **Exposed repair asset remediation**: Renamed the affected Cloudinary `authenticated` repair asset `public_id` with `invalidate=true` and updated Neon `UploadedAsset` metadata in place (`id`, `ownerId`, and repair booking link preserved). Legacy DB audit confirmed `0` public Cloudinary URLs in `RepairBooking` or `Payment`.
- **Scheduler cutover complete**: Removed `crons` from `vercel.json` so only Netlify Scheduled Functions (`0 */6 * * *`) triggers `/api/cron/release-expired`. Vercel remains available as a cold rollback without cron.
