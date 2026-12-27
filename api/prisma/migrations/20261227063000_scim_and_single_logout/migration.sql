-- 01 §68–69 — SCIM 2.0 provisioning (tokens, groups) and single logout (SAML SLO, OIDC RP-initiated logout).

-- SsoConfiguration: SCIM tokens move to scim_tokens; SAML providers get their own SP signing key pair.
ALTER TABLE "sso_configurations" DROP COLUMN "scim_enabled",
DROP COLUMN "scim_token_hash",
ADD COLUMN "sp_certificate" TEXT,
ADD COLUMN "sp_private_key_encrypted" TEXT;

-- UserSession: the identity provider session to end on sign-out (single logout).
ALTER TABLE "user_sessions" ADD COLUMN "sso_configuration_id" TEXT,
ADD COLUMN "sso_subject" TEXT,
ADD COLUMN "sso_session_index" TEXT,
ADD COLUMN "sso_name_id_format" TEXT,
ADD COLUMN "sso_id_token_encrypted" TEXT;

-- ApiCall: SCIM requests name the token used.
ALTER TABLE "api_calls" ADD COLUMN "scim_token_id" TEXT;

-- CreateTable
CREATE TABLE "scim_tokens" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "sso_configuration_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token_prefix" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_by_membership_id" TEXT,
    "expires_at" TIMESTAMP(3),
    "last_used_at" TIMESTAMP(3),
    "last_used_ip" TEXT,
    "rotated_from_id" TEXT,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scim_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scim_groups" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "sso_configuration_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "external_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scim_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scim_group_members" (
    "scim_group_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scim_group_members_pkey" PRIMARY KEY ("scim_group_id","membership_id")
);

-- CreateIndex
CREATE INDEX "user_sessions_sso_configuration_id_sso_subject_idx" ON "user_sessions"("sso_configuration_id", "sso_subject");
CREATE INDEX "api_calls_scim_token_id_idx" ON "api_calls"("scim_token_id");
CREATE UNIQUE INDEX "scim_tokens_token_hash_key" ON "scim_tokens"("token_hash");
CREATE INDEX "scim_tokens_organization_id_idx" ON "scim_tokens"("organization_id");
CREATE INDEX "scim_tokens_sso_configuration_id_idx" ON "scim_tokens"("sso_configuration_id");
CREATE INDEX "scim_groups_organization_id_idx" ON "scim_groups"("organization_id");
CREATE UNIQUE INDEX "scim_groups_sso_configuration_id_display_name_key" ON "scim_groups"("sso_configuration_id", "display_name");
CREATE INDEX "scim_group_members_membership_id_idx" ON "scim_group_members"("membership_id");

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_sso_configuration_id_fkey" FOREIGN KEY ("sso_configuration_id") REFERENCES "sso_configurations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "scim_tokens" ADD CONSTRAINT "scim_tokens_sso_configuration_id_fkey" FOREIGN KEY ("sso_configuration_id") REFERENCES "sso_configurations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "scim_groups" ADD CONSTRAINT "scim_groups_sso_configuration_id_fkey" FOREIGN KEY ("sso_configuration_id") REFERENCES "sso_configurations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "scim_group_members" ADD CONSTRAINT "scim_group_members_scim_group_id_fkey" FOREIGN KEY ("scim_group_id") REFERENCES "scim_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "scim_group_members" ADD CONSTRAINT "scim_group_members_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
