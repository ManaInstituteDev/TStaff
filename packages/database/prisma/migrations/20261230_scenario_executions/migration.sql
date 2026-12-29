-- Phase 2: Scenario Execution Workflow (3-stage activist execution with dual approval)

CREATE TYPE "ScenarioExecutionOrigin" AS ENUM ('MANAGER_ASSIGNED', 'ACTIVIST_REQUESTED');
CREATE TYPE "ScenarioExecutionStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'COMPLETED');
CREATE TYPE "ScenarioExecutionStageType" AS ENUM ('EXECUTIVE_PLANNING', 'EXECUTIVE_REPORT', 'EXPERIENCE_RECORD');
CREATE TYPE "ScenarioExecutionStageStatus" AS ENUM ('LOCKED', 'OPEN', 'SUBMITTED', 'REVISION_REQUIRED', 'APPROVED');
CREATE TYPE "ScenarioExecutionReviewerRole" AS ENUM ('EXECUTIVE_DIRECTOR', 'SCIENTIFIC_SUPERVISOR');
CREATE TYPE "ScenarioExecutionReviewDecisionType" AS ENUM ('APPROVED', 'REVISION_REQUIRED');

CREATE TABLE "scenario_executions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "scenario_id" TEXT NOT NULL,
    "activist_id" TEXT NOT NULL,
    "supervisor_id" TEXT,
    "origin" "ScenarioExecutionOrigin" NOT NULL,
    "status" "ScenarioExecutionStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "assigned_by_id" TEXT,
    "approved_by_id" TEXT,
    "request_note" TEXT,
    "decision_reason" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scenario_executions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "scenario_execution_stages" (
    "id" TEXT NOT NULL,
    "execution_id" TEXT NOT NULL,
    "stage_type" "ScenarioExecutionStageType" NOT NULL,
    "status" "ScenarioExecutionStageStatus" NOT NULL DEFAULT 'LOCKED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "file_id" TEXT,
    "visual_report_file_id" TEXT,
    "question_answers" JSONB,
    "executive_approved" BOOLEAN NOT NULL DEFAULT false,
    "scientific_approved" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scenario_execution_stages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "scenario_execution_reviews" (
    "id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "submission_version" INTEGER NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "reviewer_role" "ScenarioExecutionReviewerRole" NOT NULL,
    "decision" "ScenarioExecutionReviewDecisionType" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scenario_execution_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "scenario_executions_code_key" ON "scenario_executions"("code");
CREATE INDEX "scenario_executions_scenario_id_idx" ON "scenario_executions"("scenario_id");
CREATE INDEX "scenario_executions_activist_id_idx" ON "scenario_executions"("activist_id");
CREATE INDEX "scenario_executions_supervisor_id_idx" ON "scenario_executions"("supervisor_id");
CREATE INDEX "scenario_executions_status_idx" ON "scenario_executions"("status");

CREATE UNIQUE INDEX "scenario_execution_stages_execution_id_stage_type_key" ON "scenario_execution_stages"("execution_id", "stage_type");
CREATE INDEX "scenario_execution_stages_status_idx" ON "scenario_execution_stages"("status");

CREATE UNIQUE INDEX "scenario_execution_reviews_stage_id_submission_version_reviewer_role_key" ON "scenario_execution_reviews"("stage_id", "submission_version", "reviewer_role");
CREATE INDEX "scenario_execution_reviews_stage_id_idx" ON "scenario_execution_reviews"("stage_id");

ALTER TABLE "scenario_executions"
    ADD CONSTRAINT "scenario_executions_scenario_id_fkey"
    FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "scenario_executions"
    ADD CONSTRAINT "scenario_executions_activist_id_fkey"
    FOREIGN KEY ("activist_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "scenario_execution_stages"
    ADD CONSTRAINT "scenario_execution_stages_execution_id_fkey"
    FOREIGN KEY ("execution_id") REFERENCES "scenario_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "scenario_execution_stages"
    ADD CONSTRAINT "scenario_execution_stages_file_id_fkey"
    FOREIGN KEY ("file_id") REFERENCES "stored_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "scenario_execution_stages"
    ADD CONSTRAINT "scenario_execution_stages_visual_report_file_id_fkey"
    FOREIGN KEY ("visual_report_file_id") REFERENCES "stored_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "scenario_execution_reviews"
    ADD CONSTRAINT "scenario_execution_reviews_stage_id_fkey"
    FOREIGN KEY ("stage_id") REFERENCES "scenario_execution_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
