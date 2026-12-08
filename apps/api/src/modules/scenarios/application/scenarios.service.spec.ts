import { describe, it, expect, beforeEach, vi } from "vitest";
import { ScenariosService } from "./scenarios.service.js";
import { Scenario } from "../domain/scenario.entity.js";
import {
  ScenarioNotFoundError,
  PrerequisiteStageReviewRequiredError,
  StaleScenarioRevisionError,
  UnauthorizedSupervisorError,
} from "../domain/scenarios-errors.js";
import type { ScenarioRepositoryPort } from "./ports/scenario.repository.port.js";
import type { ResearchService } from "../../research/application/research.service.js";
import type { AssignmentsService } from "../../assignments/application/assignments.service.js";
import type { FilesService } from "../../files/application/files.service.js";

describe("ScenariosService (Unit / Domain Application)", () => {
  let scenariosService: ScenariosService;
  let mockScenarioRepo: ScenarioRepositoryPort;
  let mockResearchService: Partial<ResearchService>;
  let mockAssignmentsService: Partial<AssignmentsService>;
  const assertReadyForUse = vi.fn(async (_id: string, _owner: string) => {});
  const feedbackFileId = "86000000-0000-4000-8000-000000000001";

  const caseId = "case-uuid-42";
  const authorId = "researcher-user-1";
  const supervisorId = "supervisor-user-1";
  const unauthorizedUserId = "unauthorized-user-99";

  beforeEach(() => {
    assertReadyForUse.mockClear();
    const scenarios: Scenario[] = [];

    mockScenarioRepo = {
      findCaseIdsByFeedbackFileId: vi.fn(async () => []),
      create: vi.fn(async (s: Scenario) => {
        scenarios.push(s);
      }),
      findById: vi.fn(async (id: string) => {
        return scenarios.find((s) => s.id === id) ?? null;
      }),
      findByCaseId: vi.fn(async (cId: string) => {
        return scenarios.filter((s) => s.researchCaseId === cId);
      }),
      saveWithVersionCheck: vi.fn(
        async (s: Scenario, expectedVersion: number) => {
          const idx = scenarios.findIndex((item) => item.id === s.id);
          if (idx === -1 || scenarios[idx]!.version !== expectedVersion) {
            throw new StaleScenarioRevisionError(
              scenarios[idx]?.version ?? 0,
              expectedVersion,
            );
          }
          scenarios[idx] = s;
        },
      ),
      findInternalBank: vi.fn(async () => {
        return scenarios.filter((s) => s.status === "APPROVED_INTERNAL");
      }),
      saveDecision: vi.fn(async () => {}),
      findDecisionByIdempotencyKey: vi.fn(async () => null),
    };

    mockResearchService = {
      assertScenarioReadyForExecutiveApproval: vi.fn(async () => {}),
      scenarioPrerequisiteVersions: vi.fn(() => "1:1:1"),
      assertPrerequisitesApprovedForScenario: vi.fn(async (_cId: string) => ({}) as never),
      assertOwnerCanEditStage: vi.fn(async () => {}),
      isSupervisorAssignedToCase: vi.fn(async (_cId: string, uId: string) => uId === supervisorId),
      getCase: vi.fn(async () => ({ version: 1 } as any)),
      reviewDecision: vi.fn(async () => ({} as any)),
      submitScenarioForReview: vi.fn(async () => ({} as any)),
    };

    mockAssignmentsService = {};

    scenariosService = new ScenariosService(
      mockScenarioRepo,
      mockResearchService as ResearchService,
      mockAssignmentsService as AssignmentsService,
      undefined,
      undefined,
      { assertReadyForUse } as unknown as FilesService,
    );
  });

  it("allows drafting before prerequisite approval (FR-021, AT-08)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "سناریوی ارتقای بهره‌وری",
      summary: "چکیده تفصیلی سناریوی اقدام راهبردی جهت حل مسئله.",
      content: "متن کامل سناریو شامل مدل‌های اقدام، توالی رویدادها و شاخص‌های سنجش اثر.",
    });

    expect(scenario.id).toBeDefined();
    expect(scenario.researchCaseId).toBe(caseId);
    expect(scenario.status).toBe("DRAFT");
    expect(scenario.version).toBe(1);
    expect(mockResearchService.assertPrerequisitesApprovedForScenario).not.toHaveBeenCalled();
  });

  it("updates scenario draft with version check (CAS)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان اولیه",
      summary: "چکیده اولیه سناریو",
      content: "متن اولیه سناریو",
    });

    const updated = await scenariosService.updateScenario(scenario.id, authorId, {
      title: "عنوان بازنگری‌شده",
      expectedVersion: 1,
    });

    expect(updated.title).toBe("عنوان بازنگری‌شده");
    expect(updated.version).toBe(2);
  });

  it("submits scenario for review and transitions to UNDER_REVIEW", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو",
      content: "متن کامل سناریو",
    });

    const underReview = await scenariosService.submitScenarioForReview(
      scenario.id,
      authorId,
      1,
    );
    expect(underReview.status).toBe("UNDER_REVIEW");
    expect(underReview.version).toBe(2);
    expect(mockResearchService.submitScenarioForReview).toHaveBeenCalledWith(caseId, authorId);
  });

  it("restores the scenario draft if case-level review submission loses its version check (D-02, AT-29)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو با جزئیات کافی برای ارسال.",
      content: "متن کامل سناریو همراه با توالی اقدامات اجرایی.",
    });
    vi.mocked(mockResearchService.submitScenarioForReview!).mockRejectedValueOnce(new Error("STALE_REVISION"));

    await expect(scenariosService.submitScenarioForReview(scenario.id, authorId, 1)).rejects.toThrow("STALE_REVISION");
    const restored = await scenariosService.getScenarioById(scenario.id);
    expect(restored.status).toBe("DRAFT");
    expect(restored.version).toBe(3);
  });

  it("allows scenario submission while an upstream stage needs review (D-05, FR-061, AT-33)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو با جزئیات کافی برای ارسال.",
      content: "متن کامل سناریو همراه با توالی اقدامات اجرایی.",
    });
    vi.mocked(mockResearchService.assertPrerequisitesApprovedForScenario!).mockRejectedValueOnce(
      new PrerequisiteStageReviewRequiredError("PRESCRIPTION"),
    );

    await expect(scenariosService.submitScenarioForReview(scenario.id, authorId, 1))
      .resolves.toMatchObject({ status: "UNDER_REVIEW" });
    expect(mockResearchService.submitScenarioForReview).toHaveBeenCalledWith(caseId, authorId);
  });

  it("publishes only after two decisions on the same content version (D-11, FR-040, AT-16)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو",
      content: "متن کامل سناریو",
    });
    await scenariosService.submitScenarioForReview(scenario.id, authorId, 1);

    const approved = await scenariosService.reviewScenario(
      scenario.id,
      supervisorId,
      {
        decision: "APPROVED",
        reason: "سناریو واجد شرایط ورود به بانک داخلی سناریوها است.",
        expectedVersion: 2,
        caseVersion: 1,
        idempotencyKey: "rev-sc-key-01",
        feedbackFileId,
      },
    );

    expect(approved.status).toBe("PENDING_EXECUTIVE_APPROVAL");
    expect(approved.version).toBe(3);
    expect(assertReadyForUse).toHaveBeenCalledWith(feedbackFileId, supervisorId);
    expect(mockScenarioRepo.saveDecision).toHaveBeenCalledWith(expect.objectContaining({
      scenarioId: scenario.id, phase: "SCIENTIFIC", feedbackFileId,
    }));
    expect(await scenariosService.getInternalBank()).toEqual([]);
    const dto = { expectedVersion: 3, reason: "تأیید اجرای سناریو", idempotencyKey: "executive-decision-001" };
    await expect(scenariosService.approveExecutive(scenario.id, supervisorId, dto, ["TRACKING_DIRECTOR"])).rejects.toThrow();
    const published = await scenariosService.approveExecutive(scenario.id, supervisorId, dto, ["EXECUTIVE_DIRECTOR"]);
    expect(published.toJSON()).toMatchObject({ status: "APPROVED_INTERNAL", version: 4, submittedContentVersion: 2 });

    // Verify it appears in internal bank
    const bank = await scenariosService.getInternalBank();
    expect(bank.length).toBe(1);
    expect(bank[0]!.id).toBe(scenario.id);
  });

  it("Rule D-05 / FR-061 / AT-33: BLOCKS scenario approval if any prerequisite stage is in REVIEW_REQUIRED", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو",
      content: "متن کامل سناریو",
    });
    await scenariosService.submitScenarioForReview(scenario.id, authorId, 1);

    // Simulate stage rollback in upstream (e.g. PRESCRIPTION or EXPLANATION rolled back to REVIEW_REQUIRED)
    vi.mocked(
      mockResearchService.assertPrerequisitesApprovedForScenario!,
    ).mockRejectedValueOnce(
      new PrerequisiteStageReviewRequiredError("PRESCRIPTION"),
    );

    await expect(
      scenariosService.reviewScenario(scenario.id, supervisorId, {
        decision: "APPROVED",
        reason: "تأیید سناریو",
        expectedVersion: 2,
        caseVersion: 1,
        idempotencyKey: "rev-blocked-key-33",
      }),
    ).rejects.toThrow(PrerequisiteStageReviewRequiredError);
  });

  it("rejects unauthorized user attempting to review scenario (Negative Authorization)", async () => {
    const scenario = await scenariosService.createScenario(caseId, authorId, {
      title: "عنوان سناریو",
      summary: "چکیده سناریو",
      content: "متن کامل سناریو",
    });
    await scenariosService.submitScenarioForReview(scenario.id, authorId, 1);

    await expect(
      scenariosService.reviewScenario(scenario.id, unauthorizedUserId, {
        decision: "APPROVED",
        reason: "داوری غیرمجاز",
        expectedVersion: 2,
        caseVersion: 1,
        idempotencyKey: "unauth-sc-key-1",
        feedbackFileId,
      }),
    ).rejects.toThrow(UnauthorizedSupervisorError);
    expect(assertReadyForUse).not.toHaveBeenCalled();
  });
});

