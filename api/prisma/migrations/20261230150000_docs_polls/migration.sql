-- 15 §5b: polls (Docs), shareable into messages.
ALTER TYPE "RecordEntityType" ADD VALUE 'WIKI_POLL';

CREATE TYPE "WikiPollResultsVisibility" AS ENUM ('ALWAYS', 'AFTER_VOTE', 'AFTER_CLOSE');

CREATE TABLE "wiki_polls" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "space_id" TEXT,
    "question" TEXT NOT NULL,
    "description" TEXT,
    "allow_multiple" BOOLEAN NOT NULL DEFAULT false,
    "max_choices" INTEGER,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "results_visibility" "WikiPollResultsVisibility" NOT NULL DEFAULT 'ALWAYS',
    "allow_vote_change" BOOLEAN NOT NULL DEFAULT true,
    "closes_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_in_channel_id" TEXT,
    "owner_membership_id" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "wiki_polls_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wiki_poll_options" (
    "id" TEXT NOT NULL,
    "poll_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "wiki_poll_options_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wiki_poll_votes" (
    "id" TEXT NOT NULL,
    "poll_id" TEXT NOT NULL,
    "option_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "wiki_poll_votes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "wiki_polls_organization_id_archived_at_created_at_idx" ON "wiki_polls"("organization_id", "archived_at", "created_at");
CREATE INDEX "wiki_polls_space_id_idx" ON "wiki_polls"("space_id");
CREATE INDEX "wiki_poll_options_poll_id_sort_order_idx" ON "wiki_poll_options"("poll_id", "sort_order");
CREATE INDEX "wiki_poll_votes_poll_id_membership_id_idx" ON "wiki_poll_votes"("poll_id", "membership_id");
CREATE UNIQUE INDEX "wiki_poll_votes_option_id_membership_id_key" ON "wiki_poll_votes"("option_id", "membership_id");

ALTER TABLE "wiki_polls" ADD CONSTRAINT "wiki_polls_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wiki_polls" ADD CONSTRAINT "wiki_polls_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "wiki_spaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "wiki_poll_options" ADD CONSTRAINT "wiki_poll_options_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "wiki_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wiki_poll_votes" ADD CONSTRAINT "wiki_poll_votes_poll_id_fkey" FOREIGN KEY ("poll_id") REFERENCES "wiki_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wiki_poll_votes" ADD CONSTRAINT "wiki_poll_votes_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "wiki_poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "wiki_poll_votes" ADD CONSTRAINT "wiki_poll_votes_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
