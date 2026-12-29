-- 18 §4, §8 — time entries and timers link to support tickets (13) with a real foreign key.
-- Ids of tickets deleted before this migration would violate the new constraints.
UPDATE "time_entries" SET "ticket_id" = NULL WHERE "ticket_id" IS NOT NULL AND "ticket_id" NOT IN (SELECT "id" FROM "tickets");
UPDATE "timers" SET "ticket_id" = NULL WHERE "ticket_id" IS NOT NULL AND "ticket_id" NOT IN (SELECT "id" FROM "tickets");

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timers" ADD CONSTRAINT "timers_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 14 §6 owns keyword subscriptions (notification_keywords); the unused messaging duplicate goes.
DROP TABLE "messaging_keywords";

-- 14 §6 — a keyword match follows the member's channel settings for the event `messaging.keyword_matched`.
ALTER TABLE "notification_keywords" DROP COLUMN "channels";
