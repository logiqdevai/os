-- 07 §2: customer profile changes can also edit the company's billing profile (08).
CREATE TYPE "PortalProfileChangeTarget" AS ENUM ('COMPANY', 'CONTACT', 'BILLING_PROFILE');

ALTER TABLE "customer_portal_profile_change_requests" ADD COLUMN "target" "PortalProfileChangeTarget" NOT NULL DEFAULT 'COMPANY';
UPDATE "customer_portal_profile_change_requests" SET "target" = 'CONTACT' WHERE "contact_id" IS NOT NULL;
