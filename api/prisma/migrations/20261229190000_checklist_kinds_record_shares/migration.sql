-- 15 §3 more checklist kinds (OTHER with its own label); 12 §24 checklists can be shared into conversations
-- AlterEnum
ALTER TYPE "WikiChecklistKind" ADD VALUE 'CLIENT_ONBOARDING';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'PROJECT_KICKOFF';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'PROJECT_CLOSEOUT';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'RELEASE';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'QUALITY_CHECK';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'COMPLIANCE';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'SECURITY_REVIEW';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'MAINTENANCE';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'TRAINING';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'EVENT';
ALTER TYPE "WikiChecklistKind" ADD VALUE 'OTHER';

-- AlterEnum
ALTER TYPE "RecordEntityType" ADD VALUE 'WIKI_CHECKLIST';

-- AlterTable
ALTER TABLE "wiki_checklists" ADD COLUMN "kind_label" TEXT;
