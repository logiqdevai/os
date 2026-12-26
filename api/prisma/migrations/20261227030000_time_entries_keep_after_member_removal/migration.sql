-- Time entries stay (unassigned) when their member is removed from the organization (01 §131).
ALTER TABLE "time_entries" DROP CONSTRAINT "time_entries_membership_id_fkey";
ALTER TABLE "time_entries" ALTER COLUMN "membership_id" DROP NOT NULL;
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
