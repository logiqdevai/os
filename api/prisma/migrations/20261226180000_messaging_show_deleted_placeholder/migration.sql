-- 12 §13: keep a "message deleted" placeholder for deleted messages (organization setting).
ALTER TABLE "messaging_settings" ADD COLUMN "show_deleted_placeholder" BOOLEAN NOT NULL DEFAULT false;
