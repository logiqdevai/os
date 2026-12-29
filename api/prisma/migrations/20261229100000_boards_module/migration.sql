-- CreateEnum
CREATE TYPE "BoardKind" AS ENUM ('WHITEBOARD', 'DIAGRAM', 'DESIGN');

-- CreateEnum
CREATE TYPE "BoardGeneralAccess" AS ENUM ('RESTRICTED', 'ORGANIZATION');

-- CreateEnum
CREATE TYPE "BoardRole" AS ENUM ('OWNER', 'EDITOR', 'COMMENTER', 'VIEWER');

-- CreateEnum
CREATE TYPE "BoardPrincipalType" AS ENUM ('MEMBER', 'TEAM', 'BRANCH', 'PROJECT', 'SERVICE_ACCOUNT');

-- CreateEnum
CREATE TYPE "BoardAccessRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BoardVersionKind" AS ENUM ('AUTO', 'NAMED', 'RESTORE');

-- CreateEnum
CREATE TYPE "BoardTransferDirection" AS ENUM ('IMPORT', 'EXPORT');

-- CreateEnum
CREATE TYPE "BoardTransferFormat" AS ENUM ('FIG', 'EXCALIDRAW', 'MERMAID', 'DRAWIO', 'SVG', 'PNG', 'PDF', 'PPTX', 'TOKENS', 'CODE', 'CSV');

-- CreateEnum
CREATE TYPE "BoardTransferStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- AlterEnum
ALTER TYPE "ModuleKey" ADD VALUE 'BOARDS';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RecordEntityType" ADD VALUE 'BOARD';
ALTER TYPE "RecordEntityType" ADD VALUE 'BOARD_FRAME';

-- CreateTable
CREATE TABLE "board_settings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "allow_organization_wide_boards" BOOLEAN NOT NULL DEFAULT true,
    "default_general_access" "BoardGeneralAccess" NOT NULL DEFAULT 'RESTRICTED',
    "default_general_access_role" "BoardRole" NOT NULL DEFAULT 'VIEWER',
    "checkpoint_retention_days" INTEGER NOT NULL DEFAULT 90,
    "max_board_bytes" INTEGER NOT NULL DEFAULT 52428800,
    "max_editors_per_board" INTEGER NOT NULL DEFAULT 50,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_spaces" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "color" TEXT,
    "team_id" TEXT,
    "branch_id" TEXT,
    "project_id" TEXT,
    "default_role" "BoardRole" NOT NULL DEFAULT 'EDITOR',
    "created_by_membership_id" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_spaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_space_members" (
    "id" TEXT NOT NULL,
    "space_id" TEXT NOT NULL,
    "principal_type" "BoardPrincipalType" NOT NULL,
    "principal_id" TEXT NOT NULL,
    "role" "BoardRole" NOT NULL DEFAULT 'EDITOR',
    "added_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_space_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_folders" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "space_id" TEXT,
    "owner_membership_id" TEXT,
    "parent_id" TEXT,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boards" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "kind" "BoardKind" NOT NULL DEFAULT 'WHITEBOARD',
    "owner_membership_id" TEXT NOT NULL,
    "space_id" TEXT,
    "folder_id" TEXT,
    "project_id" TEXT,
    "project_default_role" "BoardRole",
    "general_access" "BoardGeneralAccess" NOT NULL DEFAULT 'RESTRICTED',
    "general_access_role" "BoardRole" NOT NULL DEFAULT 'VIEWER',
    "general_access_branch_id" TEXT,
    "editors_can_share" BOOLEAN NOT NULL DEFAULT true,
    "viewers_can_export" BOOLEAN NOT NULL DEFAULT true,
    "viewers_can_duplicate" BOOLEAN NOT NULL DEFAULT true,
    "hand_drawn" BOOLEAN NOT NULL DEFAULT true,
    "is_template" BOOLEAN NOT NULL DEFAULT false,
    "template_category" TEXT,
    "created_from_template" TEXT,
    "engine_version" TEXT,
    "document_bytes" INTEGER NOT NULL DEFAULT 0,
    "pending_updates" INTEGER NOT NULL DEFAULT 0,
    "thumbnail_document_id" TEXT,
    "thumbnail_dark_document_id" TEXT,
    "preview_svg" TEXT,
    "last_edited_at" TIMESTAMP(3),
    "last_edited_by_membership_id" TEXT,
    "last_checkpoint_at" TIMESTAMP(3),
    "created_by_membership_id" TEXT,
    "deleted_at" TIMESTAMP(3),
    "deleted_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_pages" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "page_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_document_updates" (
    "id" BIGSERIAL NOT NULL,
    "board_id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "actor_membership_id" TEXT,
    "actor_service_account_id" TEXT,
    "actor_api_key_id" TEXT,
    "channel" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_document_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_snapshots" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "upto_update_id" BIGINT NOT NULL DEFAULT 0,
    "data" BYTEA NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_versions" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "kind" "BoardVersionKind" NOT NULL DEFAULT 'AUTO',
    "name" TEXT,
    "description" TEXT,
    "data" BYTEA NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "restored_from_version_id" TEXT,
    "created_by_membership_id" TEXT,
    "created_by_service_account_id" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_shares" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "principal_type" "BoardPrincipalType" NOT NULL,
    "principal_id" TEXT NOT NULL,
    "role" "BoardRole" NOT NULL DEFAULT 'VIEWER',
    "expires_at" TIMESTAMP(3),
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_access_requests" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "requester_membership_id" TEXT NOT NULL,
    "message" TEXT,
    "requested_role" "BoardRole" NOT NULL DEFAULT 'VIEWER',
    "status" "BoardAccessRequestStatus" NOT NULL DEFAULT 'PENDING',
    "granted_role" "BoardRole",
    "decided_by_membership_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_comments" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "page_key" TEXT,
    "node_id" TEXT,
    "x" DOUBLE PRECISION,
    "y" DOUBLE PRECISION,
    "body" TEXT NOT NULL,
    "mentions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "author_membership_id" TEXT,
    "author_service_account_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_membership_id" TEXT,
    "task_id" TEXT,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_comment_reactions" (
    "id" TEXT NOT NULL,
    "comment_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_comment_reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_record_links" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "node_id" TEXT,
    "entity_type" "RecordEntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "label" TEXT,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_record_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_assets" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'IMAGE',
    "mimetype" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_favorites" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_favorites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_views" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "view_count" INTEGER NOT NULL DEFAULT 1,
    "last_viewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "board_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_search_entries" (
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "page_key" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "node_type" TEXT NOT NULL,
    "name" TEXT,
    "text" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_search_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_transfer_jobs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "board_id" TEXT,
    "direction" "BoardTransferDirection" NOT NULL,
    "format" "BoardTransferFormat" NOT NULL,
    "status" "BoardTransferStatus" NOT NULL DEFAULT 'QUEUED',
    "source_document_id" TEXT,
    "result_document_id" TEXT,
    "options" JSONB,
    "report" JSONB,
    "error" TEXT,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "board_transfer_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "board_settings_organization_id_key" ON "board_settings"("organization_id");

-- CreateIndex
CREATE INDEX "board_spaces_organization_id_archived_at_idx" ON "board_spaces"("organization_id", "archived_at");

-- CreateIndex
CREATE INDEX "board_space_members_principal_type_principal_id_idx" ON "board_space_members"("principal_type", "principal_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_space_members_space_id_principal_type_principal_id_key" ON "board_space_members"("space_id", "principal_type", "principal_id");

-- CreateIndex
CREATE INDEX "board_folders_organization_id_space_id_idx" ON "board_folders"("organization_id", "space_id");

-- CreateIndex
CREATE INDEX "board_folders_organization_id_owner_membership_id_idx" ON "board_folders"("organization_id", "owner_membership_id");

-- CreateIndex
CREATE INDEX "board_folders_parent_id_idx" ON "board_folders"("parent_id");

-- CreateIndex
CREATE INDEX "boards_organization_id_deleted_at_idx" ON "boards"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "boards_organization_id_owner_membership_id_idx" ON "boards"("organization_id", "owner_membership_id");

-- CreateIndex
CREATE INDEX "boards_organization_id_general_access_idx" ON "boards"("organization_id", "general_access");

-- CreateIndex
CREATE INDEX "boards_organization_id_is_template_idx" ON "boards"("organization_id", "is_template");

-- CreateIndex
CREATE INDEX "boards_space_id_idx" ON "boards"("space_id");

-- CreateIndex
CREATE INDEX "boards_folder_id_idx" ON "boards"("folder_id");

-- CreateIndex
CREATE INDEX "boards_project_id_idx" ON "boards"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_pages_board_id_page_key_key" ON "board_pages"("board_id", "page_key");

-- CreateIndex
CREATE INDEX "board_document_updates_board_id_id_idx" ON "board_document_updates"("board_id", "id");

-- CreateIndex
CREATE INDEX "board_snapshots_board_id_created_at_idx" ON "board_snapshots"("board_id", "created_at");

-- CreateIndex
CREATE INDEX "board_versions_board_id_created_at_idx" ON "board_versions"("board_id", "created_at");

-- CreateIndex
CREATE INDEX "board_versions_kind_expires_at_idx" ON "board_versions"("kind", "expires_at");

-- CreateIndex
CREATE INDEX "board_shares_principal_type_principal_id_idx" ON "board_shares"("principal_type", "principal_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_shares_board_id_principal_type_principal_id_key" ON "board_shares"("board_id", "principal_type", "principal_id");

-- CreateIndex
CREATE INDEX "board_access_requests_board_id_status_idx" ON "board_access_requests"("board_id", "status");

-- CreateIndex
CREATE INDEX "board_access_requests_requester_membership_id_status_idx" ON "board_access_requests"("requester_membership_id", "status");

-- CreateIndex
CREATE INDEX "board_comments_board_id_created_at_idx" ON "board_comments"("board_id", "created_at");

-- CreateIndex
CREATE INDEX "board_comments_parent_id_idx" ON "board_comments"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_comment_reactions_comment_id_membership_id_emoji_key" ON "board_comment_reactions"("comment_id", "membership_id", "emoji");

-- CreateIndex
CREATE INDEX "board_record_links_board_id_idx" ON "board_record_links"("board_id");

-- CreateIndex
CREATE INDEX "board_record_links_entity_type_entity_id_idx" ON "board_record_links"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_assets_board_id_hash_key" ON "board_assets"("board_id", "hash");

-- CreateIndex
CREATE INDEX "board_favorites_membership_id_idx" ON "board_favorites"("membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_favorites_board_id_membership_id_key" ON "board_favorites"("board_id", "membership_id");

-- CreateIndex
CREATE INDEX "board_views_membership_id_last_viewed_at_idx" ON "board_views"("membership_id", "last_viewed_at");

-- CreateIndex
CREATE UNIQUE INDEX "board_views_board_id_membership_id_key" ON "board_views"("board_id", "membership_id");

-- CreateIndex
CREATE INDEX "board_search_entries_board_id_idx" ON "board_search_entries"("board_id");

-- CreateIndex
CREATE UNIQUE INDEX "board_search_entries_board_id_node_id_key" ON "board_search_entries"("board_id", "node_id");

-- CreateIndex
CREATE INDEX "board_transfer_jobs_organization_id_created_at_idx" ON "board_transfer_jobs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "board_transfer_jobs_board_id_idx" ON "board_transfer_jobs"("board_id");

-- AddForeignKey
ALTER TABLE "board_settings" ADD CONSTRAINT "board_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_spaces" ADD CONSTRAINT "board_spaces_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_space_members" ADD CONSTRAINT "board_space_members_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "board_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_folders" ADD CONSTRAINT "board_folders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_folders" ADD CONSTRAINT "board_folders_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "board_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_folders" ADD CONSTRAINT "board_folders_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "board_folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boards" ADD CONSTRAINT "boards_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boards" ADD CONSTRAINT "boards_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "board_spaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boards" ADD CONSTRAINT "boards_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "board_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_pages" ADD CONSTRAINT "board_pages_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_document_updates" ADD CONSTRAINT "board_document_updates_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_snapshots" ADD CONSTRAINT "board_snapshots_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_versions" ADD CONSTRAINT "board_versions_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_shares" ADD CONSTRAINT "board_shares_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_access_requests" ADD CONSTRAINT "board_access_requests_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_comments" ADD CONSTRAINT "board_comments_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_comments" ADD CONSTRAINT "board_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "board_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_comment_reactions" ADD CONSTRAINT "board_comment_reactions_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "board_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_record_links" ADD CONSTRAINT "board_record_links_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_assets" ADD CONSTRAINT "board_assets_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_favorites" ADD CONSTRAINT "board_favorites_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_views" ADD CONSTRAINT "board_views_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_search_entries" ADD CONSTRAINT "board_search_entries_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_transfer_jobs" ADD CONSTRAINT "board_transfer_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_transfer_jobs" ADD CONSTRAINT "board_transfer_jobs_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

