-- AlterTable
ALTER TABLE "board_folders" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "board_libraries" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "contract_obligations" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "crm_activities" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "crm_notes" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "custom_forms" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employee_certifications" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employee_documents" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employee_emergency_contacts" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employee_hr_notes" ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "employee_languages" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "ledger_budgets" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "performance_goals" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_change_requests" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_checklists" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_decisions" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_deliverables" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_gates" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_handovers" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_issues" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_milestones" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_reviews" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_risks" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_status_updates" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "project_workstreams" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "support_incidents" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- AlterTable
ALTER TABLE "wiki_polls" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_membership_id" TEXT;

-- CreateIndex
CREATE INDEX "board_folders_organization_id_deleted_at_idx" ON "board_folders"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "board_libraries_organization_id_deleted_at_idx" ON "board_libraries"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "contract_obligations_contract_id_deleted_at_idx" ON "contract_obligations"("contract_id", "deleted_at");

-- CreateIndex
CREATE INDEX "crm_activities_organization_id_deleted_at_idx" ON "crm_activities"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "crm_notes_organization_id_deleted_at_idx" ON "crm_notes"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "custom_forms_organization_id_deleted_at_idx" ON "custom_forms"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employee_certifications_employee_id_deleted_at_idx" ON "employee_certifications"("employee_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employee_documents_organization_id_deleted_at_idx" ON "employee_documents"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employee_emergency_contacts_employee_id_deleted_at_idx" ON "employee_emergency_contacts"("employee_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employee_hr_notes_organization_id_deleted_at_idx" ON "employee_hr_notes"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "employee_languages_employee_id_deleted_at_idx" ON "employee_languages"("employee_id", "deleted_at");

-- CreateIndex
CREATE INDEX "ledger_budgets_organization_id_deleted_at_idx" ON "ledger_budgets"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "performance_goals_organization_id_deleted_at_idx" ON "performance_goals"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_change_requests_project_id_deleted_at_idx" ON "project_change_requests"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_checklists_project_id_deleted_at_idx" ON "project_checklists"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_decisions_project_id_deleted_at_idx" ON "project_decisions"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_deliverables_project_id_deleted_at_idx" ON "project_deliverables"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_gates_project_id_deleted_at_idx" ON "project_gates"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_handovers_project_id_deleted_at_idx" ON "project_handovers"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_issues_project_id_deleted_at_idx" ON "project_issues"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_milestones_project_id_deleted_at_idx" ON "project_milestones"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_reviews_project_id_deleted_at_idx" ON "project_reviews"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_risks_project_id_deleted_at_idx" ON "project_risks"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_status_updates_project_id_deleted_at_idx" ON "project_status_updates"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "project_workstreams_project_id_deleted_at_idx" ON "project_workstreams"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "support_incidents_organization_id_deleted_at_idx" ON "support_incidents"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "wiki_polls_organization_id_deleted_at_idx" ON "wiki_polls"("organization_id", "deleted_at");

