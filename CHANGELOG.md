# Changelog

All notable changes to **Bujji Cellulars** are documented in this file.

## [0.2.0] - 2026-12-24

### Added
- Simplified Admin Dashboard with Quick Control Center and 1-Minute Smart Product Studio.
- Smart Product Finder with typo-tolerant brand/model autocomplete and dynamic category-specific specification fields.
- SSRF-protected URL metadata importer (`JSON-LD` & OpenGraph) at `/api/admin/catalog/import-url`.
- Inline quick price/stock updates (`PATCH /api/admin/products/[id]`).
- Security modules: HTTP security headers & CSP (`next.config.ts`), RBAC permission matrix (`rbac.ts`), TOTP MFA & recovery codes (`totp.ts`), CSRF origin guard (`csrf.ts`), and SSRF IP/DNS validator (`ssrf.ts`).
- Mobile bottom navigation (`MobileBottomNav.tsx`), PWA Web App Manifest (`manifest.ts`), Service Worker (`public/sw.js`), `/offline` fallback, and UniRides-style floating `InstallAppPopup`.
- Official Bujji Cellulars BC logo across storefront, admin portal, and PWA icons.
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) and repository documentation (`docs/`).

### Removed
- Removed custom phone cover studio UI (`/customize`, `/admin/customization`, and homepage banner).

### Fixed
- Fixed Service Worker caching of `/_next/` static chunks on `localhost` that caused hydration mismatches during local development (`CACHE_NAME` bumped to `bujji-cellulars-v2`).

## [0.1.0] - 2026-12-24

### Added
- Initial Next.js 16 + TypeScript + Tailwind CSS v4 storefront, Prisma PostgreSQL schema, UPI QR checkout, mobile repair booking & 8-stage tracking, and admin portal.
