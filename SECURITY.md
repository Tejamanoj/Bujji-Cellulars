# Security Policy

## Implemented Controls

- **Authentication & Sessions**: `bcryptjs` password hashing, `HS256` signed HTTP-only cookies (`SameSite=Lax`, `Secure` in production), and rate limiting on login/register/upload/order/repair/URL-import endpoints.
- **Role-Based Access Control (RBAC)**: Server-side enforcement via `requireUser()` and `requireAdmin()` across all protected API routes, plus granular permission mapping in `src/lib/security/rbac.ts`.
- **MFA Readiness**: RFC 6238 TOTP generation/verification and SHA-256 hashed recovery codes in `src/lib/security/totp.ts`.
- **SSRF Protection**: `src/lib/security/ssrf.ts` blocks non-HTTP(S) URLs, `localhost`, `.local`/`.internal`, and private IPv4/IPv6 ranges (including DNS resolution checks) in `/api/admin/catalog/import-url`.
- **Upload Validation**: Magic-byte verification for JPG/PNG/WEBP and 5 MB size cap in `src/lib/security/uploads.ts`.
- **HTTP Headers & CSP**: Configured in `next.config.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`).
- **PWA Cache Isolation**: `public/sw.js` strictly bypasses `/admin/*`, `/api/admin/*`, `/api/auth/*`, `/api/orders/*`, `/checkout`, and `/account`.

## Reporting a Vulnerability

Please report security issues privately to `support@bujjicellulars.in` rather than opening a public issue. Never commit `.env` files, database dumps, or API keys to Git.
