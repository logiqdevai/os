-- 17 §9: share links keep only the sha256 of their token (+ last 4 characters for the UI).
-- Existing tokens are hashed in place, so links already sent out keep working.
ALTER TABLE "document_shares" ADD COLUMN "link_token_hash" TEXT;
ALTER TABLE "document_shares" ADD COLUMN "link_token_last4" VARCHAR(4);

UPDATE "document_shares"
SET "link_token_hash" = encode(sha256(convert_to("link_token", 'UTF8')), 'hex'),
    "link_token_last4" = right("link_token", 4)
WHERE "link_token" IS NOT NULL;

DROP INDEX IF EXISTS "document_shares_link_token_key";
ALTER TABLE "document_shares" DROP COLUMN "link_token";
CREATE UNIQUE INDEX "document_shares_link_token_hash_key" ON "document_shares"("link_token_hash");
