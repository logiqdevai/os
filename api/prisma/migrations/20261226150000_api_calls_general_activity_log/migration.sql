-- 01 §75, §136: the MCP tool call log becomes the general "Agent & API activity" log (MCP tool calls + REST calls
-- made outside the web app). Renamed in place; REST rows add the channel, HTTP method/status and caller IP.
ALTER TYPE "McpToolCallStatus" RENAME TO "ApiCallStatus";

ALTER TABLE "mcp_tool_calls" RENAME TO "api_calls";
ALTER TABLE "api_calls" RENAME CONSTRAINT "mcp_tool_calls_pkey" TO "api_calls_pkey";
ALTER TABLE "api_calls" RENAME CONSTRAINT "mcp_tool_calls_organization_id_fkey" TO "api_calls_organization_id_fkey";
ALTER TABLE "api_calls" RENAME CONSTRAINT "mcp_tool_calls_api_key_id_fkey" TO "api_calls_api_key_id_fkey";
ALTER TABLE "api_calls" RENAME CONSTRAINT "mcp_tool_calls_service_account_id_fkey" TO "api_calls_service_account_id_fkey";
ALTER TABLE "api_calls" RENAME COLUMN "tool_name" TO "operation";

ALTER TABLE "api_calls"
    ADD COLUMN "channel" "AccessChannel" NOT NULL DEFAULT 'MCP',
    ADD COLUMN "http_method" TEXT,
    ADD COLUMN "http_status" INTEGER,
    ADD COLUMN "ip_address" TEXT;

ALTER INDEX "mcp_tool_calls_organization_id_created_at_idx" RENAME TO "api_calls_organization_id_created_at_idx";
ALTER INDEX "mcp_tool_calls_organization_id_status_created_at_idx" RENAME TO "api_calls_organization_id_status_created_at_idx";
ALTER INDEX "mcp_tool_calls_organization_id_tool_name_created_at_idx" RENAME TO "api_calls_organization_id_operation_created_at_idx";
ALTER INDEX "mcp_tool_calls_api_key_id_idx" RENAME TO "api_calls_api_key_id_idx";
ALTER INDEX "mcp_tool_calls_service_account_id_idx" RENAME TO "api_calls_service_account_id_idx";
ALTER INDEX "mcp_tool_calls_actor_membership_id_idx" RENAME TO "api_calls_actor_membership_id_idx";
CREATE INDEX "api_calls_organization_id_channel_created_at_idx" ON "api_calls"("organization_id", "channel", "created_at");
