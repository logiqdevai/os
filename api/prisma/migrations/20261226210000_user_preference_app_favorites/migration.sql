-- Favorite apps of the main rail (01 §127): ordered app ids shown in a Favorites group at the top of the rail.
ALTER TABLE "user_preferences" ADD COLUMN "app_favorites" TEXT[] DEFAULT ARRAY[]::TEXT[];
