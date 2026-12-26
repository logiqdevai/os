-- 07 §14 — new portal users get the Customer Administrator role by default (development data: existing settings follow the new default).
ALTER TABLE "customer_portal_settings" ALTER COLUMN "default_role_slug" SET DEFAULT 'customer-administrator';
UPDATE "customer_portal_settings" SET "default_role_slug" = 'customer-administrator' WHERE "default_role_slug" = 'customer-viewer';
