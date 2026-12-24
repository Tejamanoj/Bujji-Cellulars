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
- **Database**: PostgreSQL with Prisma ORM (`prisma/schema.prisma`) + automatic local JSON fallback (`.data/store.json`) for zero-config local previews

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

- `DATABASE_URL` — PostgreSQL connection string
- `AUTH_SECRET` — 32+ character random secret for signing HTTP-only JWT session cookies
- `STORE_UPI_ID` / `STORE_UPI_NAME` — Merchant UPI details for QR checkout
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Optional image CDN (falls back to validated local uploads in `.data/uploads/`)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — Reserved for future Razorpay integration

---

## Admin Access & Demo Credentials

Open **`http://localhost:3000/admin/login`** (or click **Admin Portal** in the footer):

- **Demo Admin**: `admin@bujjicellulars.in` / `Admin@12345`
- **Demo Customer**: `customer@bujjicellulars.in` / `Customer@12345` (at `/account`)

> **Important**: Change or rotate demo credentials and set a strong `AUTH_SECRET` before deploying to production. See [`docs/ADMIN_SETUP.md`](docs/ADMIN_SETUP.md).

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
