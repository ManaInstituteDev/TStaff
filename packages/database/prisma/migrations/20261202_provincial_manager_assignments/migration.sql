CREATE TABLE "provincial_manager_assignments" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "manager_id" TEXT NOT NULL,
  "assigned_by_id" TEXT NOT NULL,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "provincial_manager_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provincial_manager_assignments_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "provincial_manager_assignments_manager_id_fkey"
    FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "provincial_manager_assignments_user_id_manager_id_key"
  ON "provincial_manager_assignments"("user_id", "manager_id");
CREATE UNIQUE INDEX "uq_provincial_manager_active_user"
  ON "provincial_manager_assignments"("user_id") WHERE "revoked_at" IS NULL;
CREATE INDEX "provincial_manager_assignments_manager_id_revoked_at_idx"
  ON "provincial_manager_assignments"("manager_id", "revoked_at");

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "users" u
    LEFT JOIN "applicants" a ON a."id" = u."applicant_id"
    WHERE u."stage" IN ('APPRENTICE', 'INTERN')
      AND (a."created_by_id" IS NULL OR a."province_id" IS NULL)
  ) THEN
    RAISE EXCEPTION 'Cannot backfill provincial manager assignments: a trainee is missing its registering provincial director or province.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "users" u
    JOIN "applicants" a ON a."id" = u."applicant_id"
    LEFT JOIN "provincial_scopes" s
      ON s."manager_id" = a."created_by_id"
      AND s."province_id" = a."province_id"
      AND s."revoked_at" IS NULL
    WHERE u."stage" IN ('APPRENTICE', 'INTERN')
      AND s."manager_id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot backfill provincial manager assignments: a registering director has no active scope for the trainee province.';
  END IF;
END $$;

INSERT INTO "provincial_manager_assignments" (
  "id", "user_id", "manager_id", "assigned_by_id", "assigned_at"
)
SELECT
  gen_random_uuid()::text,
  u."id",
  a."created_by_id",
  a."created_by_id",
  u."created_at"
FROM "users" u
JOIN "applicants" a ON a."id" = u."applicant_id"
WHERE u."stage" IN ('APPRENTICE', 'INTERN');
