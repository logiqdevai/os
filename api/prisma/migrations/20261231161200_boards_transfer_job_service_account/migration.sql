-- Transfer jobs started by a service account are listed to that service account only.
ALTER TABLE "board_transfer_jobs" ADD COLUMN "created_by_service_account_id" TEXT;
