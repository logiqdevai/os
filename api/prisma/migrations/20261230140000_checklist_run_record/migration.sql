-- 15 §3: a checklist run can be about a business record (customer, contact, deal, project, contract)
-- instead of, or as well as, a member.
ALTER TABLE "wiki_checklist_runs" ALTER COLUMN "subject_membership_id" DROP NOT NULL;
ALTER TABLE "wiki_checklist_runs" ADD COLUMN "entity_type" "RecordEntityType";
ALTER TABLE "wiki_checklist_runs" ADD COLUMN "entity_id" TEXT;
CREATE INDEX "wiki_checklist_runs_entity_type_entity_id_idx" ON "wiki_checklist_runs"("entity_type", "entity_id");
