-- 12 §56 End-to-end encryption: member key sets, conversation key epochs and envelopes, ciphertext columns, organization policy.
-- Additive only (new tables and columns with defaults).
-- CreateEnum
CREATE TYPE "MessagingKeyStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "ChannelKeyEpochReason" AS ENUM ('CREATED', 'MEMBER_REMOVED', 'KEY_REVOKED');

-- AlterTable
ALTER TABLE "messaging_settings" ADD COLUMN     "encryption_allowed_kinds" "ChannelKind"[] DEFAULT ARRAY['PRIVATE', 'PROJECT', 'DIRECT', 'GROUP_DIRECT']::"ChannelKind"[],
ADD COLUMN     "encryption_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "channels" ADD COLUMN     "current_key_epoch" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "encryption_enabled_at" TIMESTAMP(3),
ADD COLUMN     "encryption_enabled_by_user_id" TEXT,
ADD COLUMN     "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "share_history_with_new_members" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "cipher_algorithm" TEXT,
ADD COLUMN     "cipher_iv" BYTEA,
ADD COLUMN     "ciphertext" BYTEA,
ADD COLUMN     "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "key_epoch" INTEGER,
ADD COLUMN     "sender_key_id" TEXT;

-- AlterTable
ALTER TABLE "message_versions" ADD COLUMN     "cipher_iv" BYTEA,
ADD COLUMN     "ciphertext" BYTEA,
ADD COLUMN     "key_epoch" INTEGER;

-- AlterTable
ALTER TABLE "message_attachments" ADD COLUMN     "is_encrypted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "message_drafts" ADD COLUMN     "cipher_iv" BYTEA,
ADD COLUMN     "ciphertext" BYTEA,
ADD COLUMN     "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "key_epoch" INTEGER;

-- AlterTable
ALTER TABLE "message_reports" ADD COLUMN     "disclosed_plaintext" TEXT,
ADD COLUMN     "disclosed_signature" TEXT,
ADD COLUMN     "disclosed_verified" BOOLEAN;

-- CreateTable
CREATE TABLE "messaging_user_keys" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "public_agreement_key" TEXT NOT NULL,
    "public_signing_key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "encrypted_private_keys" JSONB NOT NULL,
    "master_key_by_passphrase" JSONB NOT NULL,
    "passphrase_kdf" JSONB NOT NULL,
    "master_key_by_recovery" JSONB NOT NULL,
    "recovery_kdf" JSONB NOT NULL,
    "status" "MessagingKeyStatus" NOT NULL DEFAULT 'ACTIVE',
    "revoked_at" TIMESTAMP(3),
    "revoked_by_user_id" TEXT,
    "revoke_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messaging_user_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_key_epochs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "epoch" INTEGER NOT NULL,
    "reason" "ChannelKeyEpochReason" NOT NULL,
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_key_epochs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_key_envelopes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "epoch_id" TEXT NOT NULL,
    "recipient_user_id" TEXT NOT NULL,
    "recipient_key_id" TEXT NOT NULL,
    "wrapped_key" TEXT NOT NULL,
    "ephemeral_public_key" TEXT NOT NULL,
    "wrapped_by_user_id" TEXT NOT NULL,
    "wrapped_by_key_id" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_key_envelopes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "messaging_user_keys_organization_id_user_id_status_idx" ON "messaging_user_keys"("organization_id", "user_id", "status");

-- CreateIndex
CREATE INDEX "channel_key_epochs_organization_id_idx" ON "channel_key_epochs"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "channel_key_epochs_channel_id_epoch_key" ON "channel_key_epochs"("channel_id", "epoch");

-- CreateIndex
CREATE INDEX "channel_key_envelopes_channel_id_recipient_user_id_idx" ON "channel_key_envelopes"("channel_id", "recipient_user_id");

-- CreateIndex
CREATE INDEX "channel_key_envelopes_recipient_key_id_idx" ON "channel_key_envelopes"("recipient_key_id");

-- CreateIndex
CREATE UNIQUE INDEX "channel_key_envelopes_epoch_id_recipient_key_id_key" ON "channel_key_envelopes"("epoch_id", "recipient_key_id");

-- AddForeignKey
ALTER TABLE "messaging_user_keys" ADD CONSTRAINT "messaging_user_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messaging_user_keys" ADD CONSTRAINT "messaging_user_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_key_epochs" ADD CONSTRAINT "channel_key_epochs_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_key_envelopes" ADD CONSTRAINT "channel_key_envelopes_epoch_id_fkey" FOREIGN KEY ("epoch_id") REFERENCES "channel_key_epochs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_key_envelopes" ADD CONSTRAINT "channel_key_envelopes_recipient_key_id_fkey" FOREIGN KEY ("recipient_key_id") REFERENCES "messaging_user_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_key_envelopes" ADD CONSTRAINT "channel_key_envelopes_wrapped_by_key_id_fkey" FOREIGN KEY ("wrapped_by_key_id") REFERENCES "messaging_user_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One ACTIVE key set per person and organization (Prisma cannot express a partial unique index).
CREATE UNIQUE INDEX "messaging_user_keys_one_active_idx" ON "messaging_user_keys"("organization_id", "user_id") WHERE "status" = 'ACTIVE';
