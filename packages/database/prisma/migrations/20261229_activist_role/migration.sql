-- Phase 2: Activist role (every activist must also be a researcher / INTERN)
INSERT INTO "roles" ("id", "name", "description")
VALUES (gen_random_uuid()::text, 'ACTIVIST', 'کنشگر شبکه پژوهشگران')
ON CONFLICT ("name") DO NOTHING;
