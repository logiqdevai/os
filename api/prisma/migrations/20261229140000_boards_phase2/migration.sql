-- 21 Boards phase 2/3: design reviews, frame dev status, libraries, voting, facilitation state, organization plugins; Figma integration provider; more transfer formats
-- CreateEnum
CREATE TYPE "BoardReviewStatus" AS ENUM ('OPEN', 'APPROVED', 'CHANGES_REQUESTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BoardReviewDecisionKind" AS ENUM ('APPROVED', 'CHANGES_REQUESTED');

-- CreateEnum
CREATE TYPE "BoardFrameDevStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'READY_FOR_DEV', 'CHANGED_AFTER_READY', 'DONE');

-- CreateEnum
CREATE TYPE "BoardVoteSessionStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "BoardPluginPlacement" AS ENUM ('MENU', 'TOOLBAR');

-- AlterEnum
ALTER TYPE "IntegrationProvider" ADD VALUE 'FIGMA';

-- AlterEnum
ALTER TYPE "IntegrationCategory" ADD VALUE 'DESIGN';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BoardTransferFormat" ADD VALUE 'FIGMA_REST';
ALTER TYPE "BoardTransferFormat" ADD VALUE 'SKETCH';
ALTER TYPE "BoardTransferFormat" ADD VALUE 'PEN';
ALTER TYPE "BoardTransferFormat" ADD VALUE 'JPG';
ALTER TYPE "BoardTransferFormat" ADD VALUE 'WEBP';
ALTER TYPE "BoardTransferFormat" ADD VALUE 'HTML';

-- AlterTable
ALTER TABLE "boards" ADD COLUMN     "facilitation" JSONB;

-- CreateTable
CREATE TABLE "board_reviews" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "page_key" TEXT,
    "node_ids" TEXT[],
    "reviewer_membership_ids" TEXT[],
    "status" "BoardReviewStatus" NOT NULL DEFAULT 'OPEN',
    "due_at" TIMESTAMP(3),
    "version_id" TEXT,
    "requested_by_membership_id" TEXT,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_review_decisions" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "reviewer_membership_id" TEXT NOT NULL,
    "decision" "BoardReviewDecisionKind" NOT NULL,
    "note" TEXT,
    "version_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_review_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_frame_statuses" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "page_key" TEXT,
    "name" TEXT,
    "status" "BoardFrameDevStatus" NOT NULL DEFAULT 'DRAFT',
    "ready_fingerprint" TEXT,
    "task_id" TEXT,
    "set_by_membership_id" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_frame_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_libraries" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "latest_version" INTEGER NOT NULL DEFAULT 0,
    "published_by_membership_id" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_libraries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_library_versions" (
    "id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "state" BYTEA NOT NULL,
    "manifest" JSONB NOT NULL,
    "notes" TEXT,
    "published_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_library_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_library_subscriptions" (
    "id" TEXT NOT NULL,
    "library_id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "accepted_version" INTEGER NOT NULL DEFAULT 0,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_library_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_vote_sessions" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "page_key" TEXT,
    "title" TEXT NOT NULL,
    "votes_per_person" INTEGER NOT NULL DEFAULT 3,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "status" "BoardVoteSessionStatus" NOT NULL DEFAULT 'OPEN',
    "ends_at" TIMESTAMP(3),
    "started_by_membership_id" TEXT,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_vote_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_votes" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_plugins" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "placement" "BoardPluginPlacement" NOT NULL DEFAULT 'MENU',
    "code" TEXT NOT NULL,
    "inputs" JSONB NOT NULL DEFAULT '[]',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_membership_id" TEXT,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_plugins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "board_reviews_board_id_status_idx" ON "board_reviews"("board_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "board_review_decisions_review_id_node_id_reviewer_membershi_key" ON "board_review_decisions"("review_id", "node_id", "reviewer_membership_id");

-- CreateIndex
CREATE INDEX "board_frame_statuses_board_id_status_idx" ON "board_frame_statuses"("board_id", "status");

-- CreateIndex
CREATE INDEX "board_frame_statuses_task_id_idx" ON "board_frame_statuses"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_frame_statuses_board_id_node_id_key" ON "board_frame_statuses"("board_id", "node_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_libraries_board_id_key" ON "board_libraries"("board_id");

-- CreateIndex
CREATE INDEX "board_libraries_organization_id_archived_at_idx" ON "board_libraries"("organization_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "board_library_versions_library_id_version_key" ON "board_library_versions"("library_id", "version");

-- CreateIndex
CREATE INDEX "board_library_subscriptions_board_id_idx" ON "board_library_subscriptions"("board_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_library_subscriptions_library_id_board_id_key" ON "board_library_subscriptions"("library_id", "board_id");

-- CreateIndex
CREATE INDEX "board_vote_sessions_board_id_status_idx" ON "board_vote_sessions"("board_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "board_votes_session_id_node_id_membership_id_key" ON "board_votes"("session_id", "node_id", "membership_id");

-- CreateIndex
CREATE INDEX "board_plugins_organization_id_enabled_idx" ON "board_plugins"("organization_id", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "board_plugins_organization_id_name_key" ON "board_plugins"("organization_id", "name");

-- AddForeignKey
ALTER TABLE "board_reviews" ADD CONSTRAINT "board_reviews_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_review_decisions" ADD CONSTRAINT "board_review_decisions_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "board_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_frame_statuses" ADD CONSTRAINT "board_frame_statuses_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_libraries" ADD CONSTRAINT "board_libraries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_libraries" ADD CONSTRAINT "board_libraries_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_library_versions" ADD CONSTRAINT "board_library_versions_library_id_fkey" FOREIGN KEY ("library_id") REFERENCES "board_libraries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_library_subscriptions" ADD CONSTRAINT "board_library_subscriptions_library_id_fkey" FOREIGN KEY ("library_id") REFERENCES "board_libraries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_library_subscriptions" ADD CONSTRAINT "board_library_subscriptions_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_vote_sessions" ADD CONSTRAINT "board_vote_sessions_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_votes" ADD CONSTRAINT "board_votes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "board_vote_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_plugins" ADD CONSTRAINT "board_plugins_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

