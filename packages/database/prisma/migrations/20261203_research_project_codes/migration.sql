BEGIN;
LOCK TABLE "research_cases" IN SHARE ROW EXCLUSIVE MODE;

-- Move owned cases out of the legacy code namespace before assigning the new codes.
UPDATE "research_cases"
SET "code" = '__project_renumber__' || "id"
WHERE "researcher_id" IS NOT NULL;

WITH numbered AS (
  SELECT "id", "researcher_id" || ROW_NUMBER() OVER (
    PARTITION BY "researcher_id" ORDER BY "created_at", "id"
  )::text AS new_code
  FROM "research_cases"
  WHERE "researcher_id" IS NOT NULL
)
UPDATE "research_cases" AS project
SET "code" = numbered.new_code
FROM numbered
WHERE project."id" = numbered."id";
COMMIT;
