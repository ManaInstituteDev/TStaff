CREATE FUNCTION refresh_project_codes(owner_id TEXT, account_code TEXT)
RETURNS VOID LANGUAGE SQL AS $$
  WITH numbered AS (
    SELECT "id", account_code || ROW_NUMBER() OVER (ORDER BY "created_at", "id")::text AS new_code
    FROM "research_cases"
    WHERE "researcher_id" = owner_id
  )
  UPDATE "research_cases" AS project
  SET "code" = numbered.new_code
  FROM numbered
  WHERE project."id" = numbered."id"
    AND project."code" IS DISTINCT FROM numbered.new_code;
$$;

CREATE FUNCTION refresh_project_codes_on_user_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM refresh_project_codes(NEW."id", NEW."user_code");
  RETURN NEW;
END;
$$;

CREATE TRIGGER refresh_project_codes_on_user_code
AFTER UPDATE OF "user_code" ON "users"
FOR EACH ROW WHEN (OLD."user_code" IS NULL AND NEW."user_code" IS NOT NULL)
EXECUTE FUNCTION refresh_project_codes_on_user_code();

SELECT refresh_project_codes("id", "user_code")
FROM "users" WHERE "user_code" IS NOT NULL;
