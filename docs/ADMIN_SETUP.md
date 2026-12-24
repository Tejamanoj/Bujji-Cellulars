# Admin Setup Guide

## Accessing the Admin Portal

- URL: `/admin/login` (redirects to `/admin/dashboard` upon authentication)
- Demo credentials (seeded for local development):
  - **Email**: `admin@bujjicellulars.in`
  - **Password**: `Admin@12345`

## Production Hardening Checklist

1. Set a strong 32+ character `AUTH_SECRET` in `.env` / hosting environment variables.
2. Rotate the seeded admin password immediately after running `npm run db:seed` in production.
3. Configure `STORE_UPI_ID` and `STORE_UPI_NAME` for live UPI QR generation.
4. Enable TOTP MFA enrollment for owner/admin accounts using `src/lib/security/totp.ts`.
