-- Deleting a reminder in the app also removes it from the provider calendar unless the member turns this off.
ALTER TYPE "CalendarSyncMappingStatus" ADD VALUE 'DETACHED';
ALTER TABLE "calendar_connections" ADD COLUMN "remove_deleted_reminders" BOOLEAN NOT NULL DEFAULT true;
