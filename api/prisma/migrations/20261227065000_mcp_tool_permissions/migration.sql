-- 01 §75 — per-tool permission modes for every AI agent calling MCP tools (Always allow / Ask / Never): OAuth MCP clients,
-- the in-app assistant (21), service accounts and API keys. Organization policy + each member's own choice.
-- 21 — the assistant's frozen tool index (byte-stable system prompt).

-- CreateEnum
CREATE TYPE "McpToolMode" AS ENUM ('ALLOW', 'ASK', 'BLOCK');

-- AlterTable
ALTER TABLE "assistant_conversations" ADD COLUMN "tool_index" TEXT;

-- CreateTable
CREATE TABLE "mcp_tool_policies" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "tool_name" TEXT NOT NULL,
    "mode" "McpToolMode" NOT NULL,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_tool_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_tool_permissions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "tool_name" TEXT NOT NULL,
    "mode" "McpToolMode" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_tool_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mcp_tool_policies_organization_id_tool_name_key" ON "mcp_tool_policies"("organization_id", "tool_name");

-- CreateIndex
CREATE UNIQUE INDEX "mcp_tool_permissions_organization_id_membership_id_tool_nam_key" ON "mcp_tool_permissions"("organization_id", "membership_id", "tool_name");

-- AddForeignKey
ALTER TABLE "mcp_tool_policies" ADD CONSTRAINT "mcp_tool_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_tool_permissions" ADD CONSTRAINT "mcp_tool_permissions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
