import { Scenario } from "../../domain/scenario.entity.js";
import type { ScenarioDecisionDto, ScenarioVersionDto } from "@tstaff/contracts";

export interface ScenarioReviewDecisionRecord {
  id: string;
  scenarioId: string;
  reviewerId: string;
  decision: "APPROVED" | "CHANGES_REQUESTED";
  expectedVersion: number;
  actualVersion: number;
  phase?: "SCIENTIFIC" | "EXECUTIVE";
  contentVersion?: number | null;
  feedbackFileId?: string | null;
  reason: string;
  idempotencyKey: string;
  decidedAt: Date;
}

export interface ScenarioRepositoryPort {
  findCaseIdsByFeedbackFileId(fileId: string): Promise<string[]>;
  findVersions?(scenarioId: string): Promise<ScenarioVersionDto[]>;
  findDecisions?(scenarioId: string): Promise<ScenarioDecisionDto[]>;
  create(scenario: Scenario): Promise<void>;
  findById(id: string): Promise<Scenario | null>;
  findByCaseId(caseId: string): Promise<Scenario[]>;
  findExecutiveQueue?(): Promise<Scenario[]>;
  saveWithVersionCheck(
    scenario: Scenario,
    expectedVersion: number,
  ): Promise<void>;
  findInternalBank(query?: {
    query?: string | undefined;
    cursor?: string | undefined;
    limit?: number | undefined;
  }): Promise<Scenario[]>;
  saveDecision(decision: ScenarioReviewDecisionRecord): Promise<void>;
  findDecisionByIdempotencyKey(
    key: string,
  ): Promise<ScenarioReviewDecisionRecord | null>;
}
