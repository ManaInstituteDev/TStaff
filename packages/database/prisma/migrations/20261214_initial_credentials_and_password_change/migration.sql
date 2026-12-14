-- AlterTable
ALTER TABLE "users"
ADD COLUMN "initial_password_encrypted" TEXT,
ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT true;
