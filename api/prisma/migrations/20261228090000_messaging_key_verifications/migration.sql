-- 12 §56: safety-code verification marks (signed by the verifier's key; private to the verifier).
CREATE TABLE "messaging_key_verifications" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "verifier_user_id" TEXT NOT NULL,
    "verifier_key_id" TEXT NOT NULL,
    "subject_user_id" TEXT NOT NULL,
    "subject_key_id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messaging_key_verifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "messaging_key_verifications_verifier_subject_key" ON "messaging_key_verifications"("organization_id", "verifier_user_id", "subject_user_id");
CREATE INDEX "messaging_key_verifications_subject_key_id_idx" ON "messaging_key_verifications"("subject_key_id");
CREATE INDEX "messaging_key_verifications_verifier_key_id_idx" ON "messaging_key_verifications"("verifier_key_id");

ALTER TABLE "messaging_key_verifications" ADD CONSTRAINT "messaging_key_verifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messaging_key_verifications" ADD CONSTRAINT "messaging_key_verifications_verifier_key_id_fkey" FOREIGN KEY ("verifier_key_id") REFERENCES "messaging_user_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messaging_key_verifications" ADD CONSTRAINT "messaging_key_verifications_subject_key_id_fkey" FOREIGN KEY ("subject_key_id") REFERENCES "messaging_user_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;
