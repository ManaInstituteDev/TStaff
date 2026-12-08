import { Injectable, Inject, Optional } from "@nestjs/common";
import { TRANSACTION_RUNNER, type TransactionRunner } from "../../../platform/transactions/transaction-runner.js";
import { FilesService } from "../../files/application/files.service.js";
import { hasEffectiveRole, ScenarioStructuredContentSchema } from "@tstaff/contracts";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import type {
  ApproveScenarioExecutiveDto,
  CreateScenarioDto,
  UpdateScenarioDto,
  ReviewScenarioDto,
  ScenarioBankQuery,
} from "@tstaff/contracts";
import { Scenario } from "../domain/scenario.entity.js";
import {
  ScenarioNotFoundError,
  UnauthorizedSupervisorError,
  ScenariosDomainError,
  StaleScenarioRevisionError,
} from "../domain/scenarios-errors.js";
import {
  PrerequisiteStageReviewRequiredError,
  ScenarioPrerequisiteNotMetError,
} from "../../research/domain/research-errors.js";
import { ResearchService } from "../../research/application/research.service.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import type { ScenarioRepositoryPort, ScenarioReviewDecisionRecord } from "./ports/scenario.repository.port.js";

export const SCENARIO_REPOSITORY = Symbol("SCENARIO_REPOSITORY");

@Injectable()
export class ScenariosService {
  constructor(
    @Inject(SCENARIO_REPOSITORY)
    private readonly scenarioRepo: ScenarioRepositoryPort,
    @Inject(ResearchService)
    private readonly researchService: ResearchService,
    @Inject(AssignmentsService)
    private readonly assignmentsService: AssignmentsService,
    @Optional() @Inject(TRANSACTION_RUNNER) private readonly transactions?: TransactionRunner,
    @Optional() @Inject(AuditService) private readonly audit?: AuditService,
    @Optional() @Inject(FilesService) private readonly files?: FilesService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(IdentityService) private readonly identity?: IdentityService,
  ) {}

  /**
   * Rule FR-021 / AT-08:
   * Create scenario draft for a research case once prescription stage is approved.
   * Asserts that prerequisite stages are approved and none are in REVIEW_REQUIRED (D-05, AT-33).
   */
  async createScenario(
    caseId: string,
    authorId: string,
    dto: CreateScenarioDto,
  ): Promise<Scenario> {
    await this.researchService.assertOwnerCanEditStage(caseId, "SCENARIO", authorId, true);
    await this.validateAttachment(dto.content, authorId);

    const scenario = Scenario.create({
      id: crypto.randomUUID(),
      researchCaseId: caseId,
      createdById: authorId,
      title: dto.title,
      summary: dto.summary,
      content: dto.content,
    });

    await this.scenarioRepo.create(scenario);
    return scenario;
  }

  async updateScenario(
    id: string,
    actorId: string,
    dto: UpdateScenarioDto,
  ): Promise<Scenario> {
    const scenario = await this.getScenarioById(id);
    await this.researchService.assertOwnerCanEditStage(scenario.researchCaseId, "SCENARIO", actorId, true);
    if (scenario.status === "UNDER_REVIEW") throw new ScenariosDomainError("سناریو در انتظار بررسی است", "BAD_REQUEST");
    if (dto.content !== undefined) await this.validateAttachment(dto.content, actorId);
    const updated = ["APPROVED_INTERNAL", "PENDING_EXECUTIVE_APPROVAL"].includes(scenario.status) ? scenario.startRevision(dto, dto.expectedVersion) : scenario.update(dto, dto.expectedVersion);
    await this.scenarioRepo.saveWithVersionCheck(updated, dto.expectedVersion);
    return updated;
  }

  async submitScenarioForReview(
    id: string,
    actorId: string,
    expectedVersion: number,
  ): Promise<Scenario> {
    const execute = () => this.submitScenarioWithinTransaction(id, actorId, expectedVersion);
    return this.transactions ? this.transactions.run(execute) : execute();
  }

  private async submitScenarioWithinTransaction(id: string, actorId: string, expectedVersion: number): Promise<Scenario> {
    const scenario = await this.getScenarioById(id);
    await this.researchService.assertOwnerCanEditStage(scenario.researchCaseId, "SCENARIO", actorId);
    const underReview = scenario.submitForReview(expectedVersion);
    await this.scenarioRepo.saveWithVersionCheck(underReview, expectedVersion);
    try {
      await this.researchService.submitScenarioForReview(scenario.researchCaseId, actorId);
    } catch (error) {
      if (!this.transactions) {
        await this.scenarioRepo.saveWithVersionCheck(underReview.requestChanges(underReview.version), underReview.version);
      }
      throw error;
    }
    return underReview;
  }

  /**
   * Rule FR-040 / AT-16 & D-05 / AT-33:
   * Scientific Review of Scenario:
   * If any prerequisite stage is in REVIEW_REQUIRED, publication to APPROVED_INTERNAL is strictly blocked.
   */
  async reviewScenario(
    id: string,
    reviewerId: string,
    dto: ReviewScenarioDto,
    roles: string[] = [],
  ): Promise<Scenario> {
    const execute = () => this.reviewScenarioWithinTransaction(id, reviewerId, dto, roles);
    return this.transactions ? this.transactions.run(execute) : execute();
  }

  private async reviewScenarioWithinTransaction(id: string, reviewerId: string, dto: ReviewScenarioDto, roles: string[]): Promise<Scenario> {
    const scenario = await this.getScenarioById(id);

    const isAuthorized = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || await this.researchService.isSupervisorAssignedToCase(scenario.researchCaseId, reviewerId);
    if (!isAuthorized) {
      throw new UnauthorizedSupervisorError(
        reviewerId,
        scenario.researchCaseId,
      );
    }

    // Authenticate and authorize before looking up idempotency data (AT-31).
    const existingDecision =
      await this.scenarioRepo.findDecisionByIdempotencyKey(dto.idempotencyKey);
    if (existingDecision) {
      if (existingDecision.scenarioId !== id || existingDecision.reviewerId !== reviewerId || existingDecision.decision !== dto.decision || existingDecision.phase === "EXECUTIVE" || existingDecision.expectedVersion !== dto.expectedVersion) {
        throw new ScenariosDomainError(
          "کلید یکتایی (idempotencyKey) قبلاً برای داوری دیگری استفاده شده است",
          "CONFLICT",
        );
      }
      return this.getScenarioById(id);
    }

    if (scenario.version !== dto.expectedVersion) throw new StaleScenarioRevisionError(scenario.version, dto.expectedVersion);

    // Rule D-05 / FR-061 / AT-33:
    // Assert prerequisite stages are valid and none are in REVIEW_REQUIRED
    if (dto.feedbackFileId) await this.assertReadyAttachment(dto.feedbackFileId, reviewerId);
    const updated = dto.decision === "APPROVED"
      ? scenario.approveScientifically(dto.expectedVersion, this.researchService.scenarioPrerequisiteVersions(
          await this.researchService.assertPrerequisitesApprovedForScenario(scenario.researchCaseId),
        ))
      : scenario.requestChanges(dto.expectedVersion);
    await this.researchService.reviewDecision(scenario.researchCaseId, "SCENARIO", reviewerId, {
      decision: dto.decision === "APPROVED" ? "APPROVED" : "REVISION_REQUESTED",
      expectedVersion: dto.caseVersion,
      notes: dto.reason,
    }, roles);
    await this.recordDecision(scenario, updated, reviewerId, roles, "SCIENTIFIC", dto);
    return updated;
  }

  async approveExecutive(id: string, reviewerId: string, dto: ApproveScenarioExecutiveDto, roles: string[]): Promise<Scenario> {
    if (!roles.includes("EXECUTIVE_DIRECTOR")) throw new UnauthorizedSupervisorError(reviewerId, id);
    const execute = async () => {
      const scenario = await this.getScenarioById(id);
      const existing = await this.scenarioRepo.findDecisionByIdempotencyKey(dto.idempotencyKey);
      if (existing) {
        if (existing.scenarioId !== id || existing.reviewerId !== reviewerId || existing.phase !== "EXECUTIVE" || existing.expectedVersion !== dto.expectedVersion) {
          throw new ScenariosDomainError("کلید یکتایی قبلاً برای داوری دیگری استفاده شده است", "CONFLICT");
        }
        return scenario;
      }
      const updated = scenario.approveInternal(dto.expectedVersion);
      await this.researchService.assertScenarioReadyForExecutiveApproval(scenario.researchCaseId, scenario.scientificPrerequisiteVersions);
      await this.recordDecision(scenario, updated, reviewerId, roles, "EXECUTIVE", { ...dto, decision: "APPROVED" });
      return updated;
    };
    return this.transactions ? this.transactions.run(execute) : execute();
  }

  private async recordDecision(
    scenario: Scenario, updated: Scenario, reviewerId: string, roles: string[],
    phase: NonNullable<ScenarioReviewDecisionRecord["phase"]>,
    dto: ApproveScenarioExecutiveDto & Pick<ReviewScenarioDto, "decision" | "feedbackFileId">,
  ): Promise<void> {
    await this.scenarioRepo.saveWithVersionCheck(updated, dto.expectedVersion);
    const contentVersion = updated.submittedContentVersion ?? scenario.submittedContentVersion ?? scenario.version;
    await this.scenarioRepo.saveDecision({
      id: crypto.randomUUID(), scenarioId: scenario.id, reviewerId, decision: dto.decision,
      phase, contentVersion, expectedVersion: dto.expectedVersion, actualVersion: scenario.version,
      reason: dto.reason, idempotencyKey: dto.idempotencyKey, decidedAt: new Date(),
      ...(phase === "SCIENTIFIC" && dto.feedbackFileId ? { feedbackFileId: dto.feedbackFileId } : {}),
    });
    const payload = {
      scenarioId: scenario.id, phase, contentVersion, decision: dto.decision,
      expectedVersion: dto.expectedVersion, ...(roles[0] ? { actorRole: roles[0] } : {}),
    };
    await this.audit?.recordEvent({
      aggregateType: "ResearchCase", aggregateId: scenario.researchCaseId,
      action: phase === "EXECUTIVE" ? "SCENARIO_EXECUTIVE_APPROVED" : "SCENARIO_REVIEWED",
      actorId: reviewerId, payload,
    });
    const notifications = this.notifications;
    if (phase === "SCIENTIFIC" && dto.decision === "APPROVED" && notifications && this.identity) {
      const recipients = (await this.identity.getDirectoryUsers()).filter((user) =>
        user.isActive && user.roles.includes("EXECUTIVE_DIRECTOR"));
      await Promise.all(recipients.map(({ id }) => notifications.createNotification({
        userId: id, type: "SCENARIO_EXECUTIVE_REVIEW_REQUESTED", title: "سناریو در انتظار تأیید اجرایی",
        body: "یک سناریوی تازه در کارتابل انتشار سناریو آمادهٔ بررسی است.", isCritical: false,
      })));
    }
    if (phase === "EXECUTIVE") {
      const ownerId = notifications ? (await this.researchService.getCase(scenario.researchCaseId)).researcherId : null;
      if (ownerId && ownerId !== reviewerId) await notifications?.createNotification({
        userId: ownerId, type: "SCENARIO_PUBLISHED_INTERNAL", title: "انتشار سناریو",
        body: "سناریوی شما در بانک داخلی منتشر شد.", isCritical: false,
      });
      await this.audit?.recordEvent({
        aggregateType: "ResearchCase", aggregateId: scenario.researchCaseId,
        action: "SCENARIO_PUBLISHED_INTERNAL", actorId: reviewerId, payload,
      });
    }
  }

  async getExecutiveQueue() {
    const queue = await this.scenarioRepo.findExecutiveQueue?.() ?? [];
    const ready = await this.filterWithValidPrerequisites(queue);
    return Promise.all(ready.map(async (scenario) => {
      const researchCase = await this.researchService.getCase(scenario.researchCaseId);
      return {
        ...scenario.toJSON(), caseTitle: researchCase.title, caseCode: researchCase.code,
      };
    }));
  }

  /**
   * Rule FR-023 / AT-16:
   * Query internal scenario bank (strictly internal for authorized users).
   */
  async getInternalBank(query?: ScenarioBankQuery): Promise<Scenario[]> {
    const scenarios = await this.scenarioRepo.findInternalBank(query);
    return this.filterWithValidPrerequisites(scenarios);
  }

  private async filterWithValidPrerequisites(scenarios: Scenario[]): Promise<Scenario[]> {
    const visible: Scenario[] = [];
    for (const scenario of scenarios) {
      try {
        const researchCase = await this.researchService.assertPrerequisitesApprovedForScenario(scenario.researchCaseId);
        if (scenario.scientificPrerequisiteVersions &&
          scenario.scientificPrerequisiteVersions !== this.researchService.scenarioPrerequisiteVersions(researchCase)) continue;
        visible.push(scenario);
      } catch (error) {
        if (!(error instanceof PrerequisiteStageReviewRequiredError) && !(error instanceof ScenarioPrerequisiteNotMetError)) throw error;
      }
    }
    return visible;
  }

  async getFileCaseIds(fileId: string): Promise<string[]> {
    return this.scenarioRepo.findCaseIdsByFeedbackFileId(fileId);
  }

  async getScenarioById(id: string): Promise<Scenario> {
    const scenario = await this.scenarioRepo.findById(id);
    if (!scenario) {
      throw new ScenarioNotFoundError(id);
    }
    return scenario;
  }

  private async validateAttachment(content: string, authorId: string) {
    const fileId = this.attachmentId(content);
    if (fileId) await this.assertReadyAttachment(fileId, authorId);
  }

  private async assertReadyAttachment(fileId: string, authorId: string) {
    if (!this.files) throw new ScenariosDomainError("فایل سناریو در دسترس نیست", "BAD_REQUEST");
    await this.files.assertReadyForUse(fileId, authorId);
  }

  private attachmentId(content: string) {
    try {
      const result = ScenarioStructuredContentSchema.safeParse(JSON.parse(content));
      return result.success ? result.data.fileId : undefined;
    } catch { return undefined; }
  }

  async getAttachment(scenario: Scenario, version?: number) {
    const content = version === undefined ? scenario.content : (await this.getVersions(scenario.id)).find((item) => item.version === version)?.content;
    const fileId = content && this.attachmentId(content);
    if (!fileId || !this.files) throw new ScenarioNotFoundError(scenario.id);
    return this.files.getReadyFileForLibrary(fileId);
  }

  async getVersions(id: string) {
    return this.scenarioRepo.findVersions?.(id) ?? [];
  }

  async getDecisions(id: string) {
    return this.scenarioRepo.findDecisions?.(id) ?? [];
  }

  async getScenariosByCaseId(caseId: string): Promise<Scenario[]> {
    return this.scenarioRepo.findByCaseId(caseId);
  }

  async getPendingForSupervisor(supervisorId: string, roles: string[] = ["SCIENTIFIC_SUPERVISOR"]) {
    const users = await this.assignmentsService.getUsersForSupervisor(supervisorId);
    const interns = users.filter((user) => user.stage === "INTERN");
    const internById = new Map(interns.map((user) => [user.id, user.fullName]));
    const candidates = await this.researchService.listAccessibleCases(supervisorId, roles);
    const cases = [];
    for (const item of candidates) if (hasEffectiveRole(roles, "TRACKING_DIRECTOR") || await this.researchService.isSupervisorAssignedToCase(item.id, supervisorId)) cases.push(item);
    const pending = [];
    for (const researchCase of cases) {
      for (const scenario of await this.scenarioRepo.findByCaseId(researchCase.id)) {
        if (scenario.status === "UNDER_REVIEW") pending.push({ ...scenario.toJSON(), caseId: researchCase.id, caseVersion: researchCase.version, caseCode: researchCase.code, caseTitle: researchCase.title, internName: internById.get(researchCase.researcherId ?? "") ?? "کارورز" });
      }
    }
    return pending;
  }
}

