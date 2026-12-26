-- 18 §5 — "Timesheets need approval" is off by default (development data: existing settings follow the new default).
ALTER TABLE "time_tracking_settings" ALTER COLUMN "require_approval" SET DEFAULT false;
UPDATE "time_tracking_settings" SET "require_approval" = false;
