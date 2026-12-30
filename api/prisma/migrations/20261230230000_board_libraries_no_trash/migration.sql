-- DropIndex
DROP INDEX "board_libraries_organization_id_deleted_at_idx";

-- AlterTable
ALTER TABLE "board_libraries" DROP COLUMN "deleted_at",
DROP COLUMN "deleted_by_membership_id";

