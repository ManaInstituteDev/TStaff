import { Injectable, Inject, Optional, forwardRef } from "@nestjs/common";
import { OrganizationService } from "../../organization/application/organization.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { TRANSACTION_RUNNER, type TransactionRunner } from "../../../platform/transactions/transaction-runner.js";
import { hasEffectiveRole } from "@tstaff/contracts";
import type {
  CreateResearchCaseDto,
  RollbackStageDto,
  ReviewDecisionDto,
  StageType,
} from "@tstaff/contracts";
import { ResearchCase } from "../domain/research-case.entity.js";
import {
  ResearchCaseNotFoundError,
  UnauthorizedSupervisorError,
  InvalidStageTransitionError,
  ScenarioPrerequisiteNotMetError,
  PrerequisiteStageReviewRequiredError,
} from "../domain/research-errors.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { ResourcesService } from "../../resources/application/resources.service.js";
import { NotificationsService } from "../../notifications/application/notifications.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { IncompleteSourcesStageError } from "../../resources/domain/resource-errors.js";
import type {
  ResearchRepositoryPort,
  StageInstanceDto,
} from "./ports/research.repository.port.js";

export const RESEARCH_REPOSITORY = Symbol("RESEARCH_REPOSITORY");

@Injectable()
export class ResearchService {
  constructor(
    @Inject(RESEARCH_REPOSITORY)
    private readonly researchRepo: ResearchRepositoryPort,
    @Inject(AssignmentsService)
    private readonly assignmentsService: AssignmentsService,
    @Inject(forwardRef(() => ResourcesService))
    private readonly resourcesService: ResourcesService,
    @Optional() @Inject(OrganizationService) private readonly organization?: OrganizationService,
    @Optional() @Inject(IdentityService) private readonly identity?: IdentityService,
    @Optional() @Inject(TRANSACTION_RUNNER) private readonly transactions?: TransactionRunner,
    @Optional() @Inject(AuditService) private readonly audit?: AuditService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
  ) {}

  async createCase(dto: CreateResearchCaseDto, actorId?: string, roles: string[] = []): Promise<ResearchCase> {
    const researcherId = dto.researcherId;
    const owner = researcherId && this.identity
      ? await this.identity.ensureUserCode(await this.identity.getById(researcherId))
      : undefined;
    const prefix = owner?.toJSON().userCode;
    const save = async () => {
      let code = dto.code ?? crypto.randomUUID();
      if (researcherId) {
        await this.researchRepo.lockProjectNumbering?.(researcherId);
        const projects = await this.researchRepo.findAll([researcherId]);
        const lastNumber = projects.reduce((highest, project) => {
          const suffix = prefix && project.code.startsWith(prefix) ? project.code.slice(prefix.length) : "";
          return /^[1-9]\d*$/.test(suffix) && Number.isSafeInteger(Number(suffix))
            ? Math.max(highest, Number(suffix))
            : highest;
        }, projects.length);
        code = `${prefix ?? "P-"}${prefix ? lastNumber + 1 : crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
      }
      const researchCase = ResearchCase.create({
        id: crypto.randomUUID(), title: dto.title, code, subject: dto.subject,
        ...(researcherId ? { researcherId } : {}),
      });
      await this.researchRepo.create(researchCase);
      if (actorId) {
        const delegated = researcherId && hasEffectiveRole(roles, "TRACKING_DIRECTOR");
        const supervisorId = delegated
          ? (await this.assignmentsService.getSupervisorsForUser(researcherId!)).find((item) => !item.revokedAt)?.supervisorId
          : actorId;
        if (!supervisorId) throw new UnauthorizedSupervisorError(actorId, researchCase.id);
        await this.assignmentsService.assignSupervisorToCase(researchCase.id, supervisorId, "MAIN_SUPERVISOR", delegated ? actorId : undefined);
      }
      return researchCase;
    };
    return this.transactions ? this.transactions.run(save) : save();
  }

  async getCase(id: string): Promise<ResearchCase> {
    const rCase = await this.researchRepo.findById(id);
    if (!rCase) {
      throw new ResearchCaseNotFoundError(id);
    }
    return rCase;
  }

  async isSourcesStageComplete(caseId: string): Promise<boolean> {
    try {
      await this.resourcesService.assertSourcesStageCompleteness(caseId);
      return true;
    } catch (error) {
      if (error instanceof IncompleteSourcesStageError) return false;
      throw error;
    }
  }

  async rollbackStage(
    id: string,
    dto: RollbackStageDto,
    actorId?: string,
  ): Promise<ResearchCase> {
    const rCase = await this.getCase(id);

    const updated = rCase.rollbackStage(
      dto.targetStage,
      dto.reason,
      dto.expectedVersion,
    );

    await this.researchRepo.saveWithVersionCheck(updated, dto.expectedVersion);
    await this.audit?.recordEvent({
      aggregateType: "ResearchCase",
      aggregateId: id,
      action: "STAGE_ROLLED_BACK",
      ...(actorId ? { actorId } : {}),
      payload: {
        targetStage: dto.targetStage,
        reason: dto.reason,
        expectedVersion: dto.expectedVersion,
      },
    });
    return updated;
  }

  async addSource<T>(caseId: string, ownerId: string, create: () => Promise<T>): Promise<T> {
    const operation = async () => {
      const researchCase = await this.getCase(caseId);
      if (researchCase.researcherId !== ownerId) throw new UnauthorizedSupervisorError(ownerId, caseId);
      if (researchCase.getStage("SOURCES")?.status === "APPROVED" &&
          researchCase.status !== "COMPLETED") {
        await this.rollbackStage(caseId, {
          targetStage: "SOURCES",
          reason: "افزودن منبع پس از تأیید",
          expectedVersion: researchCase.version,
        }, ownerId);
      } else {
        await this.markStageInProgress(caseId, "SOURCES", ownerId);
      }
      return create();
    };
    return this.transactions ? this.transactions.run(operation) : operation();
  }

  async sourcesHistory(caseId: string) {
    const events = await this.audit?.queryEvents({ aggregateType: "ResearchCase", aggregateId: caseId, limit: 100 }) ?? [];
    return events.map((event) => event.toJSON()).flatMap(({ id, action, payload, createdAt }) => {
      if (payload?.stageType !== "SOURCES" && payload?.targetStage !== "SOURCES") return [];
      if (action !== "STAGE_REVIEW_DECIDED" && action !== "STAGE_ROLLED_BACK" && action !== "SOURCES_SUBMITTED") return [];
      return [{
        id, action, occurredAt: createdAt,
        decision: typeof payload?.decision === "string" ? payload.decision : undefined,
        notes: typeof payload?.notes === "string" ? payload.notes : typeof payload?.reason === "string" ? payload.reason : undefined,
      }];
    });
  }

  async notifyScientificReview(caseId: string, ownerId: string, title: string) {
    if (!this.notifications) return;
    const assignments = await this.assignmentsService.getSupervisorsForUser(ownerId);
    const supervisor = assignments?.find(({ revokedAt }) => !revokedAt);
    if (!supervisor || supervisor.supervisorId === ownerId ||
        !await this.isSupervisorAssignedToCase(caseId, supervisor.supervisorId)) return;
    await this.notifications.createNotification({
      userId: supervisor.supervisorId, type: "RESEARCH_REVIEW_REQUESTED", title,
      body: "مورد تازه در کارتابل افراد نیازمند اقدام قرار گرفت.", isCritical: false,
    });
  }

  async submitSourcesForReview(caseId: string, ownerId: string, expectedVersion: number): Promise<ResearchCase> {
    await this.assertOwnerCanEditStage(caseId, "SOURCES", ownerId);
    await this.resourcesService.assertSourcesStageCompleteness(caseId);
    const researchCase = await this.getCase(caseId);
    const updated = researchCase.submitStageForReview("SOURCES", expectedVersion);
    const save = async () => {
      await this.researchRepo.saveWithVersionCheck(updated, expectedVersion);
      await this.audit?.recordEvent({
        aggregateType: "ResearchCase", aggregateId: caseId, action: "SOURCES_SUBMITTED",
        actorId: ownerId, payload: { stageType: "SOURCES", expectedVersion },
      });
      await this.notifyScientificReview(caseId, ownerId, "منابع پژوهش در انتظار بررسی");
    };
    if (this.transactions) await this.transactions.run(save); else await save();
    return updated;
  }

  async submitStageForReview(caseId: string, stageType: StageType, ownerId: string, expectedVersion: number): Promise<ResearchCase> {
    if (stageType === "SOURCES" || stageType === "SCENARIO") {
      throw new InvalidStageTransitionError(`ارسال مرحله ${stageType} باید از مسیر اختصاصی همان مرحله انجام شود`);
    }
    const researchCase = await this.getCase(caseId);
    if (researchCase.researcherId !== ownerId) throw new UnauthorizedSupervisorError(ownerId, caseId);
    const updated = researchCase.submitStageForReview(stageType, expectedVersion);
    await this.researchRepo.saveWithVersionCheck(updated, expectedVersion);
    await this.notifyScientificReview(caseId, ownerId, "گزارش پژوهش در انتظار بررسی");
    return updated;
  }

  async submitScenarioForReview(caseId: string, ownerId: string): Promise<ResearchCase> {
    await this.assertOwnerCanEditStage(caseId, "SCENARIO", ownerId);
    const researchCase = await this.getCase(caseId);
    const updated = researchCase.submitStageForReview("SCENARIO", researchCase.version);
    await this.researchRepo.saveWithVersionCheck(updated, researchCase.version);
    await this.notifyScientificReview(caseId, ownerId, "سناریو در انتظار بررسی علمی");
    return updated;
  }

  async markStageInProgress(caseId: string, stageType: StageType, ownerId: string): Promise<void> {
    await this.assertOwnerCanEditStage(caseId, stageType, ownerId);
    const researchCase = await this.getCase(caseId);
    const stage = researchCase.getStage(stageType);
    if (stage?.status === "IN_PROGRESS") return;
    const updated = researchCase.reopenStageForEditing(stageType, researchCase.version);
    await this.researchRepo.saveWithVersionCheck(updated, researchCase.version);
  }

  /**
   * Rule D-02 & D-03 / AT-29:
   * Supervisor Evaluation Decision with CAS Concurrency Check
   */
  async reviewDecision(
    id: string,
    stageType: StageType,
    supervisorUserId: string,
    dto: ReviewDecisionDto,
    roles: string[] = [],
  ): Promise<ResearchCase> {
    const isAuthorized = hasEffectiveRole(roles, "TRACKING_DIRECTOR") || await this.isSupervisorAssignedToCase(id, supervisorUserId);

    if (!isAuthorized) {
      throw new UnauthorizedSupervisorError(supervisorUserId, id);
    }

    const rCase = await this.getCase(id);
    if (stageType === "SOURCES" && dto.decision === "APPROVED") {
      await this.resourcesService.assertSourcesStageCompleteness(id);
    }
    const updated = rCase.applyReviewDecision(
      stageType,
      dto.decision,
      dto.expectedVersion,
    );

    const save = async () => {
      await this.researchRepo.saveWithVersionCheck(updated, dto.expectedVersion);
      await this.audit?.recordEvent({
        aggregateType: "ResearchCase",
        aggregateId: id,
        action: "STAGE_REVIEW_DECIDED",
        actorId: supervisorUserId,
        payload: {
          stageType,
          ...(roles[0] ? { actorRole: roles[0] } : {}),
          decision: dto.decision,
          expectedVersion: dto.expectedVersion,
          ...(dto.notes ? { notes: dto.notes } : {}),
        },
      });
      if (rCase.researcherId && rCase.researcherId !== supervisorUserId) {
        await this.notifications?.createNotification({
          userId: rCase.researcherId, type: "RESEARCH_REVIEW_DECIDED", title: "نتیجهٔ بررسی پژوهش",
          body: dto.decision === "APPROVED" ? "مرحلهٔ پژوهش تأیید شد." : "بازخورد مدیر را در پروندهٔ پژوهش ببینید.",
          isCritical: false,
        });
      }
      return updated;
    };
    return this.transactions ? this.transactions.run(save) : save();
  }

  async listCases(): Promise<ResearchCase[]> {
    return this.researchRepo.findAll();
  }

  async listCasesForResearchers(researcherIds: string[]): Promise<ResearchCase[]> {
    return researcherIds.length ? this.researchRepo.findAll(researcherIds) : [];
  }

  async isSupervisorAssignedToUser(userId: string, supervisorId: string): Promise<boolean> {
    return this.assignmentsService.isSupervisorAssignedToUser(userId, supervisorId);
  }

  async isResearchEligibleUser(userId: string): Promise<boolean> {
    return this.assignmentsService.isIntern(userId);
  }

  async isSupervisorAssignedToCase(caseId: string, supervisorId: string): Promise<boolean> {
    await this.getCase(caseId);
    return this.assignmentsService.isSupervisorAssignedToCase(caseId, supervisorId);
  }

  async assertOwnerCanEditStage(caseId: string, stageType: StageType, userId: string, allowScenarioDraft = false): Promise<void> {
    const researchCase = await this.getCase(caseId);
    if (researchCase.researcherId !== userId) throw new UnauthorizedSupervisorError(userId, caseId);
    const stage = researchCase.getStage(stageType);
    const additionalScenario = stageType === "SCENARIO" && (stage?.status === "APPROVED" || (allowScenarioDraft && stage?.status === "SUBMITTED"));
    if (!stage || (!additionalScenario && !["PENDING", "IN_PROGRESS", "REVISION_REQUESTED", "REVIEW_REQUIRED"].includes(stage.status))) {
      throw new InvalidStageTransitionError(`مرحله ${stageType} هنوز برای ویرایش باز نشده است`);
    }
  }

  async canUserAccessCase(caseId: string, userId: string, roles: string[] = []): Promise<boolean> {
    const researchCase = await this.getCase(caseId);
    if (hasEffectiveRole(roles, "TRACKING_DIRECTOR")) return true;
    if (researchCase.researcherId === userId) return true;
    if (await this.isSupervisorAssignedToCase(caseId, userId)) return true;
    if (!researchCase.researcherId) return false;
    if (await this.isSupervisorAssignedToUser(researchCase.researcherId, userId)) return true;
    if (this.organization && await this.organization.hasUserGrant(userId, researchCase.researcherId)) return true;
    if (roles.includes("PROVINCIAL_DIRECTOR") && this.organization && this.identity) {
      return this.organization.canAccessProvince(userId, await this.identity.getUserProvinceId(researchCase.researcherId));
    }
    return false;
  }

  async assertScenarioReadyForExecutiveApproval(caseId: string, scientificPrerequisiteVersions: string | null): Promise<void> {
    await this.researchRepo.lockCase?.(caseId);
    const researchCase = await this.assertPrerequisitesApprovedForScenario(caseId);
    if (researchCase.getStage("SCENARIO")?.status !== "APPROVED" ||
      scientificPrerequisiteVersions !== this.scenarioPrerequisiteVersions(researchCase)) {
      throw new ScenarioPrerequisiteNotMetError("تأیید علمی سناریو باید در مرحلهٔ جاری معتبر باشد");
    }
  }

  scenarioPrerequisiteVersions(researchCase: ResearchCase): string {
    return (["SOURCES", "EXPLANATION", "PRESCRIPTION"] as const)
      .map((type) => researchCase.getStage(type)?.version ?? 0).join(":");
  }

  async getAssignedUserIds(supervisorId: string): Promise<string[]> {
    const personal = (await this.assignmentsService.getUsersForSupervisor(supervisorId)).map((user) => user.id);
    const caseIds = new Set(await this.assignmentsService.getCaseIdsForSupervisor(supervisorId));
    const caseUsers = (await this.listCases()).filter((item) => caseIds.has(item.id)).map((item) => item.researcherId).filter((id): id is string => !!id);
    return [...new Set([...personal, ...caseUsers])];
  }

  async listAccessibleCases(userId: string, roles: string[] = [], researcherId?: string): Promise<ResearchCase[]> {
    const cases = (await this.listCases()).filter((item) => !researcherId || item.researcherId === researcherId);
    const allowed = await Promise.all(cases.map(async (item) => await this.canUserAccessCase(item.id, userId, roles) ? item : null));
    return allowed.filter((item): item is ResearchCase => item !== null);
  }

  async getStageInstance(stageId: string): Promise<StageInstanceDto> {
    const stage = await this.researchRepo.findStageInstanceById(stageId);
    if (!stage) {
      throw new InvalidStageTransitionError(
        `مرحله پژوهشی با شناسه ${stageId} یافت نشد`,
      );
    }
    return stage;
  }

  /**
   * Rule D-05 / FR-061 / AT-33:
   * Asserts that all prerequisite stages (SOURCES, EXPLANATION, PRESCRIPTION) are APPROVED
   * and none are in REVIEW_REQUIRED.
   */
  async assertPrerequisitesApprovedForScenario(caseId: string): Promise<ResearchCase> {
    const rCase = await this.getCase(caseId);

    // Check if any stage is in REVIEW_REQUIRED
    const reviewRequiredStage = rCase.stages.find(
      (s) => s.status === "REVIEW_REQUIRED",
    );
    if (reviewRequiredStage) {
      throw new PrerequisiteStageReviewRequiredError(
        reviewRequiredStage.stageType,
      );
    }

    // Stages SOURCES, EXPLANATION, PRESCRIPTION must be APPROVED
    const prerequisiteTypes: StageType[] = [
      "SOURCES",
      "EXPLANATION",
      "PRESCRIPTION",
    ];
    for (const pType of prerequisiteTypes) {
      const stage = rCase.getStage(pType);
      if (!stage || stage.status !== "APPROVED") {
        throw new ScenarioPrerequisiteNotMetError(
          `مراحل پیش‌نیاز (منابع، تبیین و تجویز) باید قبل از ورود یا تأیید سناریو تکمیل و تأیید شده باشند (مرحله ${pType} در وضعیت ${stage?.status ?? "نامشخص"} است)`,
        );
      }
    }
    return rCase;
  }
}
