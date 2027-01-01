-- 03 Proposals: customer comment author email; staff comment edits.
ALTER TABLE "proposal_comments" ADD COLUMN "author_email" TEXT;
ALTER TABLE "proposal_comments" ADD COLUMN "edited_at" TIMESTAMP(3);
