-- 12 §15 — everyone may use @channel / @here by default (development data: existing settings follow the new default).
ALTER TABLE "messaging_settings" ALTER COLUMN "broadcast_mention_policy" SET DEFAULT 'everyone';
UPDATE "messaging_settings" SET "broadcast_mention_policy" = 'everyone';
