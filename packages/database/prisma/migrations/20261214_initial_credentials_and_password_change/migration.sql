BEGIN;
SET LOCAL lock_timeout = '5s';

-- Existing accounts keep their current login flow and password hashes.
ALTER TABLE "users"
ADD COLUMN "initial_password_encrypted" TEXT,
ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- Keep the schema default for accounts created after the migration.
ALTER TABLE "users" ALTER COLUMN "must_change_password" SET DEFAULT true;

COMMIT;
