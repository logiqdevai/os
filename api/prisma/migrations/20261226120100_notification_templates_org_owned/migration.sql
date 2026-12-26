-- 14 §10 — notification templates are owned by the organization; platform templates (organization_id NULL) are dropped.
DELETE FROM "notification_template_versions" WHERE "organization_id" IS NULL;
DELETE FROM "notification_templates" WHERE "organization_id" IS NULL;

ALTER TABLE "notification_templates" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "notification_template_versions" ALTER COLUMN "organization_id" SET NOT NULL;
