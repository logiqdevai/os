-- Expense claims belong to the claimant's membership; the employee profile is optional.
-- Development stage: existing claims (test data) are dropped instead of backfilled.
DELETE FROM "expense_claims";
DROP INDEX "expense_claims_organization_id_employee_id_status_idx";
ALTER TABLE "expense_claims" RENAME COLUMN "employee_name_snapshot" TO "claimant_name_snapshot";
ALTER TABLE "expense_claims" ALTER COLUMN "employee_id" DROP NOT NULL;
ALTER TABLE "expense_claims" ADD COLUMN "membership_id" TEXT NOT NULL;
CREATE INDEX "expense_claims_organization_id_membership_id_status_idx" ON "expense_claims"("organization_id", "membership_id", "status");
