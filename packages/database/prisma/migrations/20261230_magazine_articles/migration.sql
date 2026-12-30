-- Magazine Articles Workflow: DRAFT -> PENDING_SCIENTIFIC -> PENDING_TRACKING -> PUBLISHED

CREATE TYPE "MagazineArticleStatus" AS ENUM (
  'DRAFT',
  'PENDING_SCIENTIFIC',
  'PENDING_TRACKING',
  'REVISION_REQUIRED',
  'PUBLISHED'
);

CREATE TABLE "magazine_articles" (
    "id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "supervisor_id" TEXT,
    "title" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "content_html" TEXT NOT NULL,
    "banner_file_id" TEXT,
    "status" "MagazineArticleStatus" NOT NULL DEFAULT 'DRAFT',
    "scientific_reviewer_id" TEXT,
    "scientific_note" TEXT,
    "scientific_reviewed_at" TIMESTAMP(3),
    "tracking_reviewer_id" TEXT,
    "tracking_note" TEXT,
    "tracking_reviewed_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "magazine_articles_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "magazine_articles_status_published_at_idx" ON "magazine_articles"("status", "published_at");
CREATE INDEX "magazine_articles_author_id_idx" ON "magazine_articles"("author_id");
CREATE INDEX "magazine_articles_supervisor_id_idx" ON "magazine_articles"("supervisor_id");
CREATE INDEX "magazine_articles_topic_idx" ON "magazine_articles"("topic");

ALTER TABLE "magazine_articles"
    ADD CONSTRAINT "magazine_articles_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "magazine_articles"
    ADD CONSTRAINT "magazine_articles_banner_file_id_fkey"
    FOREIGN KEY ("banner_file_id") REFERENCES "stored_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
