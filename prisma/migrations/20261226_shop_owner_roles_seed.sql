-- Additive migration (Step 2 of 2 — run AFTER Step 1 enum values commit!)
-- PostgreSQL forbids inserting rows using a newly added enum value in the same transaction.
-- Does NOT promote any existing ADMIN account or create any real user accounts.

INSERT INTO "Role" ("id", "name", "description", "createdAt", "updatedAt")
VALUES
  ('role_shop_owner', 'SHOP_OWNER', 'Shop owner daily business operations', NOW(), NOW()),
  ('role_super_admin', 'SUPER_ADMIN', 'Super administrator full system access', NOW(), NOW())
ON CONFLICT ("name") DO NOTHING;

-- Explicit manual promotion template (run ONLY for your authorized email after verification):
-- UPDATE "User"
-- SET "roleId" = (SELECT "id" FROM "Role" WHERE "name" = 'SUPER_ADMIN'),
--     "updatedAt" = NOW()
-- WHERE "email" = 'YOUR_AUTHORIZED_EMAIL';
