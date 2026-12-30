-- Form, API and Phone support channels: a Form channel links a Docs form, conversations record the form submission
-- that opened them and the caller's phone number, and messages can be logged phone calls.
CREATE TYPE "SupportCallDirection" AS ENUM ('INBOUND', 'OUTBOUND');

ALTER TABLE "support_channels" ADD COLUMN "form_id" TEXT,
ADD COLUMN "phone_number" TEXT;

ALTER TABLE "support_conversations" ADD COLUMN "customer_phone" TEXT,
ADD COLUMN "form_submission_id" TEXT;

ALTER TABLE "support_messages" ADD COLUMN "call_direction" "SupportCallDirection",
ADD COLUMN "call_duration_seconds" INTEGER;

CREATE INDEX "support_channels_form_id_idx" ON "support_channels"("form_id");

CREATE UNIQUE INDEX "support_conversations_form_submission_id_key" ON "support_conversations"("form_submission_id");
