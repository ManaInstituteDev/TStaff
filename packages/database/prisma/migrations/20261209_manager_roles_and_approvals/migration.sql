ALTER TYPE "ApplicantStatus" ADD VALUE 'APPROVED_PENDING_ASSIGNMENT' BEFORE 'APPROVED';
ALTER TYPE "ScenarioStatus" ADD VALUE 'PENDING_EXECUTIVE_APPROVAL' BEFORE 'APPROVED_INTERNAL';

ALTER TABLE "applicants" ADD COLUMN "study_document_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "scenarios"
  ADD COLUMN "submitted_content_version" INTEGER,
  ADD COLUMN "scientific_prerequisite_versions" TEXT;
ALTER TABLE "review_decisions"
  ADD COLUMN "scenario_review_phase" TEXT,
  ADD COLUMN "scenario_content_version" INTEGER;

INSERT INTO "roles" ("id", "name", "description")
VALUES ('baf86596-3961-41c5-8746-8055090446b8', 'EXECUTIVE_DIRECTOR', 'مدیر اجرایی')
ON CONFLICT ("name") DO NOTHING;

-- Preserve pre-admission assignments as history before returning unfinished files to the new queue.
INSERT INTO "audit_events" ("id", "aggregate_type", "aggregate_id", "action", "actor_id", "payload")
SELECT gen_random_uuid()::text, 'Applicant', a."id", 'LEGACY_APPLICANT_ALLOCATION_RETIRED', a."initial_supervisor_assigned_by_id",
       jsonb_build_object('supervisorId', a."initial_supervisor_id", 'assignedAt', a."initial_supervisor_assigned_at")
FROM "applicants" a
WHERE a."status" IN ('PENDING', 'IN_REVIEW', 'REOPEN_REQUESTED')
  AND a."initial_supervisor_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."applicant_id" = a."id");

UPDATE "applicants" a
SET "status" = CASE WHEN a."status" = 'IN_REVIEW' THEN 'PENDING'::"ApplicantStatus" ELSE a."status" END,
    "initial_supervisor_id" = NULL,
    "initial_supervisor_assigned_by_id" = NULL,
    "initial_supervisor_assigned_at" = NULL
WHERE a."status" IN ('PENDING', 'IN_REVIEW', 'REOPEN_REQUESTED')
  AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."applicant_id" = a."id");
