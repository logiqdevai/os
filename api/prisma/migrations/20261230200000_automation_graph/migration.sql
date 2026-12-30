-- Development stage: workflows move from an ordered step list to a graph. Old rules, versions, runs and saved
-- templates use the list shape and are dropped (test data only).
DELETE FROM "automation_rules";
DELETE FROM "automation_rule_templates";

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AutomationActionKind" ADD VALUE 'WAIT_FOR_EVENT';
ALTER TYPE "AutomationActionKind" ADD VALUE 'LOOP';
ALTER TYPE "AutomationActionKind" ADD VALUE 'MERGE';
ALTER TYPE "AutomationActionKind" ADD VALUE 'TRANSFORM';
ALTER TYPE "AutomationActionKind" ADD VALUE 'SUB_WORKFLOW';
ALTER TYPE "AutomationActionKind" ADD VALUE 'STOP';

-- AlterEnum
ALTER TYPE "AutomationAiStepKind" ADD VALUE 'AGENT';

-- AlterTable
ALTER TABLE "automation_rules" DROP COLUMN "actions",
ADD COLUMN     "graph" JSONB NOT NULL;

-- AlterTable
ALTER TABLE "automation_rule_versions" DROP COLUMN "actions",
ADD COLUMN     "graph" JSONB NOT NULL;

-- AlterTable
ALTER TABLE "automation_runs" DROP COLUMN "current_step_index",
ADD COLUMN     "parent_run_step_id" TEXT;

-- AlterTable
ALTER TABLE "automation_run_steps" ADD COLUMN     "iteration" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "automation_run_waiters" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "event_keys" TEXT[],
    "entity_id" TEXT,
    "conditions" JSONB,
    "expires_at" TIMESTAMP(3),
    "matched_event_id" TEXT,
    "matched_event" JSONB,
    "resolved_at" TIMESTAMP(3),
    "resolution" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_run_waiters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "automation_run_waiters_step_id_key" ON "automation_run_waiters"("step_id");

-- CreateIndex
CREATE INDEX "automation_run_waiters_organization_id_resolved_at_idx" ON "automation_run_waiters"("organization_id", "resolved_at");

-- CreateIndex
CREATE INDEX "automation_run_waiters_run_id_idx" ON "automation_run_waiters"("run_id");

-- CreateIndex
CREATE INDEX "automation_run_waiters_resolved_at_expires_at_idx" ON "automation_run_waiters"("resolved_at", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "automation_run_steps_run_id_step_key_iteration_key" ON "automation_run_steps"("run_id", "step_key", "iteration");

-- AddForeignKey
ALTER TABLE "automation_run_waiters" ADD CONSTRAINT "automation_run_waiters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_run_waiters" ADD CONSTRAINT "automation_run_waiters_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "automation_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_run_waiters" ADD CONSTRAINT "automation_run_waiters_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "automation_run_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
