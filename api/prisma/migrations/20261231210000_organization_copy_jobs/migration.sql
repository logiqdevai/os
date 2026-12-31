-- 01 §149: create an organization from an existing one (background copy job).
CREATE TYPE "OrganizationCopyStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

CREATE TABLE "organization_copy_jobs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "source_organization_id" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "categories" TEXT[],
    "status" "OrganizationCopyStatus" NOT NULL DEFAULT 'QUEUED',
    "result" JSONB,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_copy_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "organization_copy_jobs_organization_id_created_at_idx" ON "organization_copy_jobs"("organization_id", "created_at");
CREATE INDEX "organization_copy_jobs_source_organization_id_idx" ON "organization_copy_jobs"("source_organization_id");

ALTER TABLE "organization_copy_jobs" ADD CONSTRAINT "organization_copy_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organization_copy_jobs" ADD CONSTRAINT "organization_copy_jobs_source_organization_id_fkey" FOREIGN KEY ("source_organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organization_copy_jobs" ADD CONSTRAINT "organization_copy_jobs_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
