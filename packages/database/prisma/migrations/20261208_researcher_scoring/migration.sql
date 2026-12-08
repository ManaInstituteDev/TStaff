CREATE TABLE "researcher_scores" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "supervisor_id" TEXT NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_scores_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "researcher_scores_user_id_key" ON "researcher_scores"("user_id");

ALTER TABLE "researcher_scores"
  ADD CONSTRAINT "researcher_scores_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "researcher_scores"
  ADD CONSTRAINT "researcher_scores_supervisor_id_fkey"
  FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
