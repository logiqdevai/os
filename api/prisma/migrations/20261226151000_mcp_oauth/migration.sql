-- 01 §75: the MCP endpoint authenticates with OAuth 2.1 only (dynamic client registration, PKCE, consent per
-- organization). API keys keep working for REST but no longer for /mcp.
CREATE TABLE "mcp_oauth_clients" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "client_secret_ciphertext" TEXT,
    "client_secret_expires_at" TIMESTAMP(3),
    "client_name" TEXT,
    "client_uri" TEXT,
    "logo_uri" TEXT,
    "software_id" TEXT,
    "software_version" TEXT,
    "redirect_uris" TEXT[],
    "token_endpoint_auth_method" TEXT NOT NULL DEFAULT 'none',
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3),
    CONSTRAINT "mcp_oauth_clients_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "mcp_oauth_clients_client_id_key" ON "mcp_oauth_clients"("client_id");

CREATE TABLE "mcp_oauth_grants" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by_membership_id" TEXT,
    CONSTRAINT "mcp_oauth_grants_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "mcp_oauth_grants_organization_id_revoked_at_idx" ON "mcp_oauth_grants"("organization_id", "revoked_at");
CREATE INDEX "mcp_oauth_grants_membership_id_idx" ON "mcp_oauth_grants"("membership_id");
CREATE INDEX "mcp_oauth_grants_client_id_idx" ON "mcp_oauth_grants"("client_id");
ALTER TABLE "mcp_oauth_grants" ADD CONSTRAINT "mcp_oauth_grants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mcp_oauth_grants" ADD CONSTRAINT "mcp_oauth_grants_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "mcp_oauth_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "mcp_oauth_tokens" (
    "id" TEXT NOT NULL,
    "grant_id" TEXT NOT NULL,
    "access_token_hash" TEXT NOT NULL,
    "refresh_token_hash" TEXT,
    "access_expires_at" TIMESTAMP(3) NOT NULL,
    "refresh_expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "mcp_oauth_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "mcp_oauth_tokens_access_token_hash_key" ON "mcp_oauth_tokens"("access_token_hash");
CREATE UNIQUE INDEX "mcp_oauth_tokens_refresh_token_hash_key" ON "mcp_oauth_tokens"("refresh_token_hash");
CREATE INDEX "mcp_oauth_tokens_grant_id_idx" ON "mcp_oauth_tokens"("grant_id");
ALTER TABLE "mcp_oauth_tokens" ADD CONSTRAINT "mcp_oauth_tokens_grant_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "mcp_oauth_grants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "api_calls" ADD COLUMN "oauth_grant_id" TEXT;
