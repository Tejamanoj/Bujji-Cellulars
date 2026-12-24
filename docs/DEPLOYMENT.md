# Deployment Guide

## Recommended Platform

Deploy on **Vercel** with a managed **PostgreSQL** database (Neon, Supabase, or RDS).

## Required Environment Variables

- `DATABASE_URL`
- `AUTH_SECRET`
- `STORE_UPI_ID`
- `STORE_UPI_NAME`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (recommended for persistent image storage on serverless hosts)

## Pre-Deployment Commands

```bash
npm ci
npx prisma generate
npx prisma db push
npm run build
```
