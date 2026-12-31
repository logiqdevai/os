-- Admin session revocation is per organization: the session keeps working in the user's other organizations.
ALTER TABLE "user_sessions" ADD COLUMN "revoked_organization_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];
