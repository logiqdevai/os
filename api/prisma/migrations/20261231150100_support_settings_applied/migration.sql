-- Support settings applied (13 §3, §7): auto replies, ticket inactivity, preferred AI model.

-- AlterTable
ALTER TABLE "support_messages" ADD COLUMN "is_auto_reply" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN "inactive_since" TIMESTAMP(3);

-- AlterTable: ai_model is a model id of the organization's AI connection; null = the connection's default model.
ALTER TABLE "support_settings" ALTER COLUMN "ai_model" DROP NOT NULL,
ALTER COLUMN "ai_model" DROP DEFAULT;
UPDATE "support_settings" SET "ai_model" = NULL WHERE "ai_model" = 'jev';
