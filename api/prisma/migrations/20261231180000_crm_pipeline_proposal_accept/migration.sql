-- 02 ↔ 03: per pipeline, what an accepted proposal does to its linked deal.
ALTER TABLE "crm_pipelines" ADD COLUMN "win_on_proposal_accept" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "crm_pipelines" ADD COLUMN "customer_on_proposal_accept" BOOLEAN NOT NULL DEFAULT true;
