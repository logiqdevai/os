-- 13 §5 widget: identified visitors (LogiqSupport("identify")), signed identity, app-provided attributes
-- AlterTable
ALTER TABLE "support_conversations" ADD COLUMN "external_user_id" TEXT,
ADD COLUMN "identity_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "visitor_attributes" JSONB;

-- CreateIndex
CREATE INDEX "support_conversations_channel_id_external_user_id_idx" ON "support_conversations"("channel_id", "external_user_id");
