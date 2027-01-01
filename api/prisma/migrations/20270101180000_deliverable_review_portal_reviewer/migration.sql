-- Portal deliverable reviews keep the customer's user, so the agency sees who decided (07 §7).
CREATE INDEX "project_deliverable_reviews_reviewer_user_id_idx" ON "project_deliverable_reviews"("reviewer_user_id");

ALTER TABLE "project_deliverable_reviews" ADD CONSTRAINT "project_deliverable_reviews_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
