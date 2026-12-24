# Database Guide

## Schema (`prisma/schema.prisma`)

Bujji Cellulars uses a normalized PostgreSQL schema with Prisma ORM:

- **Users & Access**: `Role`, `User`, `CustomerProfile`, `Address`
- **Catalog**: `Category`, `Brand`, `Product`, `ProductImage`, `ProductVariant`, `Review`
- **Inventory**: `Inventory`, `InventoryTransaction`
- **Orders & Payments**: `Cart`, `CartItem`, `Coupon`, `Order`, `OrderItem`, `Payment`
- **Repairs**: `RepairBooking`, `RepairStatusHistory`
- **Operations**: `StoreSettings`, `AuditLog`, `Customization`, `CustomizationImage`

## Local Fallback

When `DATABASE_URL` is not configured or PostgreSQL is offline, `src/lib/data/store-service.ts` automatically falls back to `.data/store.json` (gitignored) so all storefront and admin workflows remain testable.

## Commands

```bash
docker compose up -d
npm run db:generate
npm run db:push
npm run db:seed
```
