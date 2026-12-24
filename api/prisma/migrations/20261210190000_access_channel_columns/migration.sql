-- CreateEnum
CREATE TYPE "AccessChannel" AS ENUM ('UI', 'API', 'MCP', 'AUTOMATION', 'SYSTEM');

-- AlterEnum
ALTER TYPE "PlatformEventSource" ADD VALUE 'MCP';

-- AlterTable
ALTER TABLE "activity_events" ADD COLUMN     "actor_service_account_id" TEXT,
ADD COLUMN     "api_key_id" TEXT,
ADD COLUMN     "channel" "AccessChannel" NOT NULL DEFAULT 'SYSTEM',
ADD COLUMN     "confirmed_by_membership_id" TEXT,
ADD COLUMN     "mcp_client_name" TEXT,
ADD COLUMN     "mcp_tool_name" TEXT;

-- AlterTable
ALTER TABLE "audit_events" ADD COLUMN     "actor_membership_id" TEXT,
ADD COLUMN     "api_key_id" TEXT,
ADD COLUMN     "channel" "AccessChannel" NOT NULL DEFAULT 'SYSTEM',
ADD COLUMN     "confirmed_by_membership_id" TEXT,
ADD COLUMN     "mcp_client_name" TEXT,
ADD COLUMN     "mcp_tool_call_id" TEXT,
ADD COLUMN     "mcp_tool_name" TEXT;

-- CreateIndex
CREATE INDEX "audit_events_organization_id_channel_created_at_idx" ON "audit_events"("organization_id", "channel", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_api_key_id_idx" ON "audit_events"("api_key_id");

-- CreateIndex
CREATE INDEX "audit_events_mcp_tool_call_id_idx" ON "audit_events"("mcp_tool_call_id");

