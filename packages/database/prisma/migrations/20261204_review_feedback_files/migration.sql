ALTER TABLE "review_decisions" ADD COLUMN "feedback_file_id" TEXT REFERENCES "stored_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "review_decisions_feedback_file_id_idx" ON "review_decisions" ("feedback_file_id");
