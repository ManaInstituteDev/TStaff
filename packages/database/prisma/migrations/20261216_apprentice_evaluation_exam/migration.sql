ALTER TABLE "apprentice_evaluations"
  ADD COLUMN IF NOT EXISTS "exam_payload" JSONB,
  ADD COLUMN IF NOT EXISTS "exam_submission" JSONB;
