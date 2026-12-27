-- 12 §11: self-destructing messages, and indexes for the scheduled-delivery and expiry sweeps.
ALTER TABLE "messages" ADD COLUMN "expires_at" TIMESTAMP(3),
ADD COLUMN "expire_after_seconds" INTEGER;

CREATE INDEX "messages_status_scheduled_for_idx" ON "messages"("status", "scheduled_for");
CREATE INDEX "messages_expires_at_idx" ON "messages"("expires_at");
