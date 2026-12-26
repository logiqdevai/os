-- 01 §14 — no hard-coded regional default: organizations get the creator's browser timezone (UTC only as a last resort).
ALTER TABLE "organizations" ALTER COLUMN "default_timezone" SET DEFAULT 'UTC';
