ALTER TABLE "users" ADD COLUMN "user_code" TEXT;
ALTER TABLE "users" ADD CONSTRAINT "users_user_code_format" CHECK ("user_code" ~ '^[0-9]{13}$');
CREATE UNIQUE INDEX "users_user_code_key" ON "users" ("user_code");

-- Allocate a random unused slot atomically. Keep the existing code once issued.
CREATE FUNCTION issue_user_code(account_id TEXT, prefix TEXT, suffix TEXT, slot INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  assigned TEXT;
  candidate TEXT;
BEGIN
  SELECT "user_code" INTO assigned FROM "users" WHERE "id" = account_id FOR UPDATE;
  IF NOT FOUND OR assigned IS NOT NULL THEN RETURN assigned; END IF;
  FOR offset_number IN 0..99999 LOOP
    candidate := prefix || lpad(((slot + offset_number) % 100000)::text, 5, '0') || suffix;
    BEGIN
      UPDATE "users" SET "user_code" = candidate WHERE "id" = account_id;
      RETURN candidate;
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;
  END LOOP;
  RAISE EXCEPTION 'No user code slots available';
END;
$$;
