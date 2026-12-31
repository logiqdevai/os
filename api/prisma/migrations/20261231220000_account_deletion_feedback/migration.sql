-- CreateEnum
CREATE TYPE "AccountDeletionReason" AS ENUM ('NOT_USING_ANYMORE', 'MISSING_FEATURES', 'TOO_EXPENSIVE', 'TOO_HARD_TO_USE', 'SWITCHING_TO_ANOTHER_TOOL', 'PRIVACY_CONCERNS', 'DUPLICATE_ACCOUNT', 'BUSINESS_CLOSED', 'OTHER');

-- CreateTable
CREATE TABLE "account_deletion_feedback" (
    "id" TEXT NOT NULL,
    "reasons" "AccountDeletionReason"[],
    "other_reason" TEXT,
    "organizations_removed" INTEGER NOT NULL DEFAULT 0,
    "organizations_left" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_deletion_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_deletion_feedback_created_at_idx" ON "account_deletion_feedback"("created_at");
