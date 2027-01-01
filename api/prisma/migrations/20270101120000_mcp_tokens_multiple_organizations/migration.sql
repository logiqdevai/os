-- One MCP token can act in several organizations: it links to one grant per organization (mcp_oauth_token_grants).
-- Existing token pairs are dropped; MCP clients sign in again.
DELETE FROM "mcp_oauth_tokens";

ALTER TABLE "mcp_oauth_tokens" DROP CONSTRAINT "mcp_oauth_tokens_grant_id_fkey";
DROP INDEX "mcp_oauth_tokens_grant_id_idx";
ALTER TABLE "mcp_oauth_tokens" DROP COLUMN "grant_id",
ADD COLUMN "client_id" TEXT NOT NULL,
ADD COLUMN "default_organization_id" TEXT NOT NULL;

CREATE TABLE "mcp_oauth_token_grants" (
    "token_id" TEXT NOT NULL,
    "grant_id" TEXT NOT NULL,

    CONSTRAINT "mcp_oauth_token_grants_pkey" PRIMARY KEY ("token_id","grant_id")
);

CREATE INDEX "mcp_oauth_token_grants_grant_id_idx" ON "mcp_oauth_token_grants"("grant_id");
CREATE INDEX "mcp_oauth_tokens_client_id_idx" ON "mcp_oauth_tokens"("client_id");

ALTER TABLE "mcp_oauth_tokens" ADD CONSTRAINT "mcp_oauth_tokens_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "mcp_oauth_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mcp_oauth_token_grants" ADD CONSTRAINT "mcp_oauth_token_grants_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "mcp_oauth_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mcp_oauth_token_grants" ADD CONSTRAINT "mcp_oauth_token_grants_grant_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "mcp_oauth_grants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
