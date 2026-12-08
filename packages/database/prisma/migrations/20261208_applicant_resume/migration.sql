ALTER TABLE "applicants"
  ADD COLUMN "resume_file_id" TEXT;

CREATE UNIQUE INDEX "applicants_resume_file_id_key"
  ON "applicants"("resume_file_id");

ALTER TABLE "applicants"
  ADD CONSTRAINT "applicants_resume_file_id_fkey"
  FOREIGN KEY ("resume_file_id") REFERENCES "stored_objects"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
