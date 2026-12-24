-- 12 §55: optional HMAC signing of inbound messaging webhook posts.
ALTER TABLE "messaging_integrations" ADD COLUMN "signing_secret" TEXT;
ALTER TABLE "messaging_integrations" ADD COLUMN "require_signature" BOOLEAN NOT NULL DEFAULT false;
