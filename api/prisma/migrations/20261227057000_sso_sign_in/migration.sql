-- 01 §69–71 — SSO sign-in: test sign-in state on the identity provider, and role assignments granted by SSO group mappings.

-- AlterTable
ALTER TABLE "sso_configurations" ADD COLUMN "tested_at" TIMESTAMP(3),
ADD COLUMN "last_test" JSONB,
ADD COLUMN "last_sign_in_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "role_assignments" ADD COLUMN "sso_configuration_id" TEXT;

-- CreateIndex
CREATE INDEX "role_assignments_sso_configuration_id_idx" ON "role_assignments"("sso_configuration_id");

-- AddForeignKey
ALTER TABLE "role_assignments" ADD CONSTRAINT "role_assignments_sso_configuration_id_fkey" FOREIGN KEY ("sso_configuration_id") REFERENCES "sso_configurations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
