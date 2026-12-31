-- CreateEnum
CREATE TYPE "AiUsageStatus" AS ENUM ('SUCCEEDED', 'FAILED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AiOperation" AS ENUM ('TEXT', 'OBJECT', 'EMBEDDING', 'AGENT_TURN', 'JUDGE');

-- CreateTable
CREATE TABLE "ai_usage_events" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "integration_connection_id" TEXT,
    "provider" "IntegrationProvider" NOT NULL,
    "model" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "module" "ModuleKey",
    "operation" "AiOperation" NOT NULL,
    "status" "AiUsageStatus" NOT NULL DEFAULT 'SUCCEEDED',
    "error_message" TEXT,
    "channel" "AccessChannel" NOT NULL DEFAULT 'SYSTEM',
    "actor_type" "AuditActorType" NOT NULL DEFAULT 'SYSTEM',
    "actor_membership_id" TEXT,
    "api_key_id" TEXT,
    "service_account_id" TEXT,
    "oauth_grant_id" TEXT,
    "mcp_tool" TEXT,
    "api_call_id" TEXT,
    "automation_run_id" TEXT,
    "record_type" TEXT,
    "record_id" TEXT,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_read_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_write_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost_micros" BIGINT,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_usage_events_organization_id_created_at_idx" ON "ai_usage_events"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_usage_events_organization_id_feature_created_at_idx" ON "ai_usage_events"("organization_id", "feature", "created_at");

-- CreateIndex
CREATE INDEX "ai_usage_events_organization_id_actor_membership_id_created_idx" ON "ai_usage_events"("organization_id", "actor_membership_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_usage_events_organization_id_status_created_at_idx" ON "ai_usage_events"("organization_id", "status", "created_at");

-- AddForeignKey
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: one event per AI call already on record, so Admin → AI usage shows the history from before this table.
-- Daily rollups (integration_usage_daily) cannot be split into calls, so the sources are the per-call rows that exist:
-- assistant turns, campaign AI generations, automation AI steps and the audit events AI features write. Audit events
-- redact token counts, so those rows carry the model, actor, channel and (where logged) cost, without tokens.

-- Provider of a model name (rows that did not store it).
CREATE FUNCTION pg_temp.ai_provider(model TEXT) RETURNS "IntegrationProvider" LANGUAGE sql IMMUTABLE AS $$
  SELECT (CASE WHEN model ILIKE 'claude%' THEN 'ANTHROPIC' WHEN model ILIKE 'jev%' THEN 'TYPESAFE' ELSE 'OPENAI' END)::"IntegrationProvider"
$$;

-- The organization's connection of that provider (default first), for rows that did not store it.
CREATE FUNCTION pg_temp.ai_connection(org TEXT, provider "IntegrationProvider") RETURNS TEXT LANGUAGE sql STABLE AS $$
  SELECT id FROM "integration_connections" WHERE "organization_id" = org AND "provider" = provider ORDER BY "is_default" DESC, "created_at" ASC LIMIT 1
$$;

-- 1. In-app assistant turns (tokens and cost stored per message).
INSERT INTO "ai_usage_events" ("id", "organization_id", "integration_connection_id", "provider", "model", "feature", "module", "operation", "status", "error_message", "channel", "actor_type", "actor_membership_id", "record_type", "record_id", "input_tokens", "output_tokens", "cost_micros", "created_at")
SELECT gen_random_uuid()::text, m."organization_id", COALESCE(c."integration_connection_id", pg_temp.ai_connection(m."organization_id", m."provider")), m."provider", COALESCE(m."model", c."model", 'unknown'),
       'assistant.chat', NULL, 'AGENT_TURN', CASE WHEN m."status" = 'FAILED' THEN 'FAILED' ELSE 'SUCCEEDED' END::"AiUsageStatus", LEFT(m."error", 500),
       'UI', 'USER', c."membership_id", 'assistant_conversation', c."id", COALESCE(m."input_tokens", 0), COALESCE(m."output_tokens", 0), m."cost_micros", m."created_at"
FROM "assistant_messages" m
JOIN "assistant_conversations" c ON c."id" = m."conversation_id"
WHERE m."role" = 'ASSISTANT' AND m."provider" IS NOT NULL AND m."status" IN ('COMPLETE', 'FAILED');

-- 2. Campaign AI writing (tokens stored, cost not).
INSERT INTO "ai_usage_events" ("id", "organization_id", "integration_connection_id", "provider", "model", "feature", "module", "operation", "channel", "actor_type", "actor_membership_id", "record_type", "record_id", "input_tokens", "output_tokens", "created_at")
SELECT gen_random_uuid()::text, g."organization_id", pg_temp.ai_connection(g."organization_id", pg_temp.ai_provider(g."model")), pg_temp.ai_provider(g."model"), g."model",
       'communications.generate', 'COMMUNICATION', 'TEXT',
       CASE WHEN g."requested_by_membership_id" IS NULL THEN 'SYSTEM' ELSE 'UI' END::"AccessChannel", CASE WHEN g."requested_by_membership_id" IS NULL THEN 'SYSTEM' ELSE 'USER' END::"AuditActorType", g."requested_by_membership_id",
       CASE WHEN g."template_id" IS NOT NULL THEN 'comm_template' END, g."template_id", COALESCE(g."input_tokens", 0), COALESCE(g."output_tokens", 0), g."created_at"
FROM "comm_ai_generations" g
WHERE g."model" IS NOT NULL;

-- 3. Automation AI steps and agents (tokens, cost and latency stored).
INSERT INTO "ai_usage_events" ("id", "organization_id", "integration_connection_id", "provider", "model", "feature", "module", "operation", "status", "channel", "actor_type", "automation_run_id", "record_type", "record_id", "input_tokens", "output_tokens", "cost_micros", "latency_ms", "created_at")
SELECT gen_random_uuid()::text, s."organization_id", pg_temp.ai_connection(s."organization_id", COALESCE(UPPER(s."provider")::"IntegrationProvider", pg_temp.ai_provider(s."model"))),
       COALESCE(UPPER(s."provider")::"IntegrationProvider", pg_temp.ai_provider(s."model")), s."model",
       CASE WHEN s."kind" = 'AGENT' THEN 'automation.ai_agent' ELSE 'automation.ai_step' END, 'AUTOMATION', CASE WHEN s."kind" = 'AGENT' THEN 'AGENT_TURN' ELSE 'TEXT' END::"AiOperation",
       CASE WHEN s."error" IS NOT NULL THEN 'FAILED' ELSE 'SUCCEEDED' END::"AiUsageStatus", 'AUTOMATION', 'SYSTEM', s."run_id", 'automation_rule', r."rule_id",
       COALESCE(s."input_tokens", 0), COALESCE(s."output_tokens", 0), CASE WHEN s."cost_amount" IS NOT NULL THEN ROUND(s."cost_amount" * 1000000)::bigint END, s."latency_ms", s."created_at"
FROM "automation_ai_steps" s
LEFT JOIN "automation_runs" r ON r."id" = s."run_id"
WHERE s."model" IS NOT NULL;

-- 4. Other AI features, from their audit events (model, actor, channel, cost when logged; tokens are redacted there
--    except the board usage block).
INSERT INTO "ai_usage_events" ("id", "organization_id", "integration_connection_id", "provider", "model", "feature", "module", "operation", "channel", "actor_type", "actor_membership_id", "api_key_id", "mcp_tool", "api_call_id", "record_type", "record_id", "input_tokens", "output_tokens", "cost_micros", "created_at")
SELECT gen_random_uuid()::text, a."organization_id", pg_temp.ai_connection(a."organization_id", pg_temp.ai_provider(a."metadata"->>'model')), pg_temp.ai_provider(a."metadata"->>'model'), a."metadata"->>'model',
       f.feature, f.module::"ModuleKey", f.operation::"AiOperation", a."channel", a."actor_type", a."actor_membership_id", a."api_key_id", a."mcp_tool_name", a."mcp_tool_call_id",
       f.record_type, f.record_id,
       COALESCE((a."metadata"->'usage'->>'input')::int, 0), COALESCE((a."metadata"->'usage'->>'output')::int, 0),
       CASE WHEN jsonb_typeof(a."metadata"->'cost') = 'number' THEN ROUND((a."metadata"->>'cost')::numeric * 1000000)::bigint END,
       a."created_at"
FROM "audit_events" a
CROSS JOIN LATERAL (
  SELECT * FROM (VALUES
    ('board.ai_generated', 'boards.' || CASE a."metadata"->>'kind' WHEN 'wireframe' THEN 'wireframe' WHEN 'stickies' THEN 'stickies' ELSE 'diagram' END, 'BOARDS', 'OBJECT', 'board', a."resource_id"),
    ('board.ai_asked', 'boards.ask', 'BOARDS', 'TEXT', 'board', a."resource_id"),
    ('board.ai_summarized', 'boards.summarize', 'BOARDS', 'OBJECT', 'board', a."resource_id"),
    ('proposal.ai_generated', 'proposals.generate', 'PROPOSALS', 'OBJECT', 'proposal', a."resource_id"),
    ('project_status_update.ai_drafted', 'projects.status_update', 'PROJECTS', 'TEXT', 'project', a."metadata"->>'project_id'),
    ('release.notes_ai_drafted', 'tasks.release_notes', 'TASKS', 'TEXT', 'release', a."resource_id"),
    ('contract.ai_review_run', 'contracts.review', 'CONTRACTS', 'OBJECT', 'contract', a."resource_id"),
    ('contract.ai_obligations_extracted', 'contracts.extract_obligations', 'CONTRACTS', 'OBJECT', 'contract', a."resource_id"),
    ('support_ai.reply_suggested', 'support.reply_suggestion', 'SUPPORT', 'TEXT', 'support_conversation', a."resource_id"),
    ('support_ai.summary_generated', 'support.summarize', 'SUPPORT', 'TEXT', 'support_conversation', a."resource_id"),
    ('support_ai.auto_replied', 'support.agent_answer', 'SUPPORT', 'TEXT', 'support_conversation', a."resource_id"),
    ('support_ai.work_item_drafted', CASE WHEN a."actor_membership_id" IS NULL THEN 'support.work_detection' ELSE 'support.draft_work_item' END, 'SUPPORT', 'OBJECT', 'support_conversation', a."resource_id"),
    ('message.work_item_drafted', 'messaging.draft_work_item', 'MESSAGING', 'OBJECT', 'channel', a."metadata"->>'channel_id'),
    ('wiki_ai.question_answered', 'docs.ask', 'BUSINESS_DOCS', 'TEXT', NULL, NULL)
  ) AS v(event_type, feature, module, operation, record_type, record_id)
  WHERE v.event_type = a."event_type"
) f
WHERE a."organization_id" IS NOT NULL
  AND COALESCE(a."metadata"->>'model', '') <> ''
  AND COALESCE(a."metadata"->>'available', 'true') <> 'false';
