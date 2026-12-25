<div align="center">
  <img src="public/images/bujji-logo.jpg" alt="Bujji Cellulars Logo" width="110" />
  <h1>Bujji Cellulars</h1>
  <p>A full-stack electronics e-commerce platform with smart product management, secure authentication, inventory tracking, mobile repair services, and PWA support.</p>
</div>

---

## Main Features

- **Customer Storefront (`/`, `/shop`, `/products/[slug]`, `/cart`, `/checkout`, `/account`)**:
  - Minimal White + Electric Blue (`#2563EB`) design with `Geist` typography and reduced-motion Framer Motion transitions.
  - 12 product categories across Smartphones, Mobile Accessories, Chargers & Cables, Earphones & Headphones, Power Banks, Back Covers, Screen Protectors, Inverters, Batteries, Refrigerators, Televisions, and Other Electronics.
  - Real-time search modal, brand/category/price/availability filters, sorting, and pagination.
  - Persistent shopping cart with coupon validation (`WELCOME10`, `BUJJI1500`, `COVERFREE`, `POWER3200`).
  - Home Delivery & Store Pickup checkout with dynamic UPI QR generation (`qrcode`), UTR submission, and manual admin payment verification.
- **Mobile Repair Booking & Live Tracking (`/repairs`)**:
  - Online booking for 8 repair categories with device photo upload and unique reference numbers (`REP-YYYY-XXXX`).
  - 8-stage repair progress tracker from *Booking received* to *Completed*.
- **Simplified Admin Dashboard (`/admin/*`)**:
  - Quick Control Center for *Add Product*, *Update Stock*, *Manage Orders*, *Verify Payments*, and *Repair Booking*.
  - **1-Minute Smart Product Studio**: Category-first workflow, typo-tolerant brand/model autocomplete (local DB + verified reference catalog), dynamic category-specific specification fields, SSRF-protected *Import from URL* (JSON-LD & OpenGraph), duplicate detection, and inline quick price/stock editing.
  - Transaction-safe inventory management (deducts stock on verified UPI confirmation, restores on eligible cancellation) with audit logs.
- **Progressive Web App (PWA) & Mobile Experience**:
  - Responsive mobile bottom navigation (`Home`, `Shop`, `Repairs`, `Cart`, `Account`).
  - Web App Manifest (`/manifest.webmanifest`), custom BC app icons, Service Worker (`public/sw.js`) with secure bypass for `/admin/*`, `/checkout`, `/account`, and `/api/*`, branded `/offline` fallback, and UniRides-style floating install card.

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend**: Next.js Route Handlers, Zod validation, `jose` (HS256 HTTP-only sessions), `bcryptjs`
- **Hosting**: Netlify Free (`netlify.toml`, Node 22, `@netlify/plugin-nextjs`, scheduled cleanup function every 6 hours)
- **Database**: Neon PostgreSQL with Prisma ORM (`prisma/schema.prisma`)
- **Media & Email**: Cloudinary (public CDN for products, server-proxied `authenticated` delivery for private repair/payment images), Resend (`onboarding@resend.dev` testing sender until a custom domain is verified)
- **Live Site**: https://bujji-cellulars.netlify.app/ (previous Vercel deployment retained as cold rollback without cron)

---

## Project Folder Structure

```text
├── .github/workflows/ci.yml   # GitHub Actions CI (typecheck, lint, build)
├── docs/                      # Architecture, DB, Admin, Testing & Deployment guides
├── prisma/
│   ├── schema.prisma          # Normalized PostgreSQL schema
│   └── seed.ts                # Demo catalog, coupons, customer & admin seed
├── public/
│   ├── icons/                 # PWA PNG icons (192, 512, maskable, apple-touch)
│   ├── images/                # Brand logo & studio product photography
│   └── sw.js                  # Service Worker with offline fallback
└── src/
    ├── app/
    │   ├── (store)/           # Customer storefront routes
    │   ├── admin/             # Protected admin portal routes
    │   ├── api/               # REST route handlers
    │   ├── manifest.ts        # PWA Web App Manifest
    │   └── offline/           # Branded offline fallback page
    ├── components/            # Reusable UI, navigation, cart, PWA & product components
    ├── lib/                   # DB, auth, security (RBAC, TOTP, CSRF, SSRF), catalog & validations
    └── types/                 # Domain & UI TypeScript interfaces
```

---

## Prerequisites & Installation

- **Node.js** 20+ (tested on Node 24.13)
- **PostgreSQL** 16+ (optional for local UI preview; required for production)

```bash
npm install
cp .env.example .env
```

---

## Running Locally

```bash
# Development server (http://localhost:3000)
npm run dev

# Production build & start
npm run build
npm run start
```

### Database Setup (PostgreSQL)

```bash
docker compose up -d
npm run db:push
npm run db:seed
```

---

## Environment Variables

See [`.env.example`](.env.example):

- `DATABASE_URL` — Neon PostgreSQL pooled connection string
- `AUTH_SECRET` — 32+ character random secret for signing HTTP-only JWT session cookies
- `CRON_SECRET` — Strong random secret for `/api/cron/release-expired` (fail-closed)
- `STORE_UPI_ID` / `STORE_UPI_NAME` — Merchant UPI details for QR checkout
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Image storage (public CDN for products; authenticated server-side proxy for private repair/payment photos)
- `RESEND_API_KEY`, `EMAIL_FROM` — Password reset emails (`onboarding@resend.dev` delivers only to your Resend signup email until a custom domain is verified)
- `NEXT_PUBLIC_SITE_URL` — Optional site URL override (Netlify provides `URL` automatically)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — Reserved for future Razorpay integration

---

## Admin Access & Security

Open **`/admin/login`** (or click the **Admin Portal** shield icon in the navbar / footer):

- Protected admin routes (`/admin/dashboard`, `/admin/products`, `/admin/inventory`, `/admin/orders`, `/admin/repairs`, `/admin/customers`, `/admin/settings`) enforce **server-side** `requireAdmin()` verification inside `src/app/admin/(protected)/layout.tsx` (`export const instant = false`, `Cache-Control: private, no-store`).
- Supports **TOTP MFA** with single-use SHA-256 recovery codes (`SELECT ... FOR UPDATE`), global session invalidation via `User.sessionVersion`, and atomic single-use password reset tokens.
- Private repair and payment images are proxied server-side via `/api/uploads/asset/[id]` — upstream signed Cloudinary URLs are never exposed to the client.
- See [`docs/ADMIN_SETUP.md`](docs/ADMIN_SETUP.md) and [`docs/SCALABILITY_REPORT.md`](docs/SCALABILITY_REPORT.md).

---

## Testing & Verification

```bash
npx tsc --noEmit
npm run lint
npm run build
```

See [`docs/TESTING.md`](docs/TESTING.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for full verification and production deployment steps.

---

## Known Limitations

- Live SMS OTP verification and external licensed manufacturer product APIs require production provider credentials.
- In local preview mode without PostgreSQL, data persists to `.data/store.json` (excluded from Git).
