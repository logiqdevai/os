-- A user added by an admin before signing up (e.g. a new hire from an employee record) has no password yet.
ALTER TABLE "users" ALTER COLUMN "password" DROP NOT NULL;

-- Pending users created with a random placeholder hash never chose a password: clear it so the app shows "no account yet"
-- and their invitation lets them sign up.
UPDATE "users" SET "password" = NULL WHERE "status" = 'INVITED' AND "password_changed_at" IS NULL AND "last_login_at" IS NULL;
