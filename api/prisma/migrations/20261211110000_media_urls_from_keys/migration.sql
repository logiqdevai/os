-- Profile photos and organization logos keep only their storage key. Public URLs are built from the key and API_URL when
-- a response is sent (shared/media/media-urls.ts), so a URL written by one environment (e.g. http://localhost:3001)
-- can never leak into another.

-- User: the key already exists; the stored URL goes.
ALTER TABLE "users" DROP COLUMN "profile_photo_url";

-- Organization: logo keys move from the branding JSON into columns; stored URLs go.
ALTER TABLE "organizations" ADD COLUMN "logo_key" TEXT,
ADD COLUMN "logo_dark_key" TEXT;

UPDATE "organizations"
SET "logo_key" = "branding"->>'logo_key',
    "logo_dark_key" = "branding"->>'logo_dark_key',
    "branding" = "branding" - 'logo_key' - 'logo_dark_key' - 'logo_dark_url' - 'logo_url'
WHERE "branding" IS NOT NULL AND jsonb_typeof("branding") = 'object';

ALTER TABLE "organizations" DROP COLUMN "logo_url";
