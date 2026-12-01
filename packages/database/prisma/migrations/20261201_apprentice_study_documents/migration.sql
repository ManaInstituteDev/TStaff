ALTER TABLE "users" ADD COLUMN "study_document_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
