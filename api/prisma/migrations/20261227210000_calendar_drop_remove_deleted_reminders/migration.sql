-- The keep/remove choice moved to the event delete dialog (per delete); the account setting goes.
ALTER TABLE "calendar_connections" DROP COLUMN "remove_deleted_reminders";
