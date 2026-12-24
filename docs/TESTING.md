# Testing Guide

## Automated Checks

```bash
# TypeScript type checking
npx tsc --noEmit

# ESLint
npm run lint

# Production build (verifies all static, partial, and dynamic routes)
npm run build
```

## Security Self-Test

```bash
npx tsx -e "import { generateTotpSecret, generateTotpToken, verifyTotpToken } from './src/lib/security/totp'; import { isBlockedIp } from './src/lib/security/ssrf'; const s = generateTotpSecret(); const t = generateTotpToken(s); if (!verifyTotpToken(s, t)) throw new Error('TOTP failed'); if (!isBlockedIp('127.0.0.1') || !isBlockedIp('169.254.169.254')) throw new Error('SSRF guard failed'); console.log('SECURITY_SELF_TEST_OK');"
```

## Manual Verification Checklist

- **Storefront**: `/`, `/shop`, `/products/[slug]`, `/cart`, `/checkout`, `/repairs`, `/account`.
- **PWA**: `/manifest.webmanifest`, `/offline`, and the floating *Install Bujji Cellulars* card.
- **Admin**: `/admin/login`, `/admin/dashboard`, `/admin/products` (Smart Finder + URL Importer + Quick Edit), `/admin/inventory`, `/admin/orders`, `/admin/repairs`, `/admin/customers`.
