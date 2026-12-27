-- 19 §5, §7 — Google / Microsoft calendar sync through Composio, sync mappings for any calendar source, member calendar sources.
-- Development data only: existing sync mappings are dropped (they referenced events by FK).
DELETE FROM "calendar_event_sync_mappings";
-- DropForeignKey
ALTER TABLE "calendar_event_sync_mappings" DROP CONSTRAINT "calendar_event_sync_mappings_event_id_fkey";
-- DropIndex
DROP INDEX "calendar_connections_watch_expires_at_idx";
-- DropIndex
DROP INDEX "calendar_connections_organization_id_membership_id_provider_key";
-- DropIndex
DROP INDEX "calendar_event_sync_mappings_event_id_connection_calendar_i_key";
-- AlterTable
ALTER TABLE "calendar_preferences" DROP COLUMN "projected_modules",
ADD COLUMN     "calendar_sources" TEXT[] DEFAULT ARRAY[]::TEXT[];
-- AlterTable
ALTER TABLE "calendar_connections" DROP COLUMN "credentials",
DROP COLUMN "watch_channel_id",
DROP COLUMN "watch_expires_at",
DROP COLUMN "watch_resource_id",
ADD COLUMN     "composio_account_id" TEXT,
ADD COLUMN     "composio_trigger_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "push_sources" TEXT[] DEFAULT ARRAY['attended_events', 'message_reminders', 'crm_follow_ups', 'crm_calls']::TEXT[],
ADD COLUMN     "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sync_reminders" BOOLEAN NOT NULL DEFAULT true;
-- AlterTable
ALTER TABLE "calendar_connection_calendars" ADD COLUMN     "is_default_target" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "sync_enabled" SET DEFAULT true;
-- AlterTable
ALTER TABLE "calendar_event_sync_mappings" DROP COLUMN "event_id",
ADD COLUMN     "source" TEXT NOT NULL,
ADD COLUMN     "source_id" TEXT NOT NULL;
-- CreateIndex
CREATE UNIQUE INDEX "calendar_connections_composio_account_id_key" ON "calendar_connections"("composio_account_id");
-- CreateIndex
CREATE INDEX "calendar_event_sync_mappings_source_source_id_idx" ON "calendar_event_sync_mappings"("source", "source_id");
-- CreateIndex
CREATE UNIQUE INDEX "calendar_event_sync_mappings_connection_calendar_id_source__key" ON "calendar_event_sync_mappings"("connection_calendar_id", "source", "source_id");
