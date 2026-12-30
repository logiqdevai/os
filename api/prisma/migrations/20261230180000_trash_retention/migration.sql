-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "trash_retention_days" INTEGER DEFAULT 30;

-- AlterTable
ALTER TABLE "organization_modules" ADD COLUMN     "trash_retention_days" INTEGER,
ADD COLUMN     "trash_retention_inherit" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "crm_companies" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "crm_contacts" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "crm_leads" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "crm_deals" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "proposal_templates" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "proposals" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "ledger_records" ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "comm_templates" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "comm_recipient_lists" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "segments" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "support_canned_responses" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "knowledge_articles" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "document_settings" DROP COLUMN "soft_delete_recovery_days";

-- AlterTable
ALTER TABLE "documents" DROP COLUMN "purge_scheduled_at";

-- AlterTable
ALTER TABLE "time_entries" ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "calendar_events" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "automation_rules" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- CreateIndex
CREATE INDEX "crm_companies_organization_id_deleted_at_idx" ON "crm_companies"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "crm_contacts_organization_id_deleted_at_idx" ON "crm_contacts"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "crm_leads_organization_id_deleted_at_idx" ON "crm_leads"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "crm_deals_organization_id_deleted_at_idx" ON "crm_deals"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "proposal_templates_organization_id_deleted_at_idx" ON "proposal_templates"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "proposals_organization_id_deleted_at_idx" ON "proposals"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "contracts_organization_id_deleted_at_idx" ON "contracts"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "projects_organization_id_deleted_at_idx" ON "projects"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_organization_id_deleted_at_idx" ON "tasks"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "invoices_organization_id_deleted_at_idx" ON "invoices"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "ledger_records_organization_id_deleted_at_idx" ON "ledger_records"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employees_organization_id_deleted_at_idx" ON "employees"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "comm_templates_organization_id_deleted_at_idx" ON "comm_templates"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "comm_recipient_lists_organization_id_deleted_at_idx" ON "comm_recipient_lists"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "segments_organization_id_deleted_at_idx" ON "segments"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "campaigns_organization_id_deleted_at_idx" ON "campaigns"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tickets_organization_id_deleted_at_idx" ON "tickets"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "support_canned_responses_organization_id_deleted_at_idx" ON "support_canned_responses"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "knowledge_articles_organization_id_deleted_at_idx" ON "knowledge_articles"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "time_entries_organization_id_deleted_at_idx" ON "time_entries"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "calendar_events_organization_id_deleted_at_idx" ON "calendar_events"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "automation_rules_organization_id_deleted_at_idx" ON "automation_rules"("organization_id", "deleted_at");

