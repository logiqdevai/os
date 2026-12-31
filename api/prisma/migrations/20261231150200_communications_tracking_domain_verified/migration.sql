-- Communications (11): tracking domain verification. Tracked links and the open pixel use a sender domain's tracking
-- domain once its CNAME points at the API host.

-- AlterTable
ALTER TABLE "comm_sender_domains" ADD COLUMN "tracking_domain_verified_at" TIMESTAMP(3);
