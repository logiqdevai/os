-- Starter data applied to an organization, one row per provider (api/src/shared/starter-data).
CREATE TABLE "organization_starter_data_runs" (
    "organization_id" TEXT NOT NULL,
    "provider_key" TEXT NOT NULL,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_starter_data_runs_pkey" PRIMARY KEY ("organization_id","provider_key")
);

ALTER TABLE "organization_starter_data_runs" ADD CONSTRAINT "organization_starter_data_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
