ALTER TABLE "support_conversations" ADD COLUMN "cc_emails" TEXT[] DEFAULT ARRAY[]::TEXT[];
