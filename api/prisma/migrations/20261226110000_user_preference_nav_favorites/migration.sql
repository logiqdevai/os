-- Sidebar favorites (ordered in-app paths) per user.
ALTER TABLE "user_preferences" ADD COLUMN "nav_favorites" TEXT[] DEFAULT ARRAY[]::TEXT[];
