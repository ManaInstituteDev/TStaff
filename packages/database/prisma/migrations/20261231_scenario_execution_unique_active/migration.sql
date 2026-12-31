-- H-11: Prevent duplicate pending or active executions for the same (scenario_id, activist_id) pair
CREATE UNIQUE INDEX IF NOT EXISTS "scenario_executions_one_active_per_pair_key"
  ON "scenario_executions" ("scenario_id", "activist_id")
  WHERE "status" IN ('PENDING_APPROVAL', 'ACTIVE');
