import { ConflictException, ForbiddenException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { ApplicantsController } from "../src/modules/applicants/presentation/applicants.controller.js";
import { ScientificAssignmentsController } from "../src/modules/assignments/presentation/scientific-assignments.controller.js";
import { MagazineService } from "../src/modules/magazine/application/magazine.service.js";
import { ScenarioExecutionsService } from "../src/modules/scenarios/application/scenario-executions.service.js";

describe("Applicants referral write isolation (H-1)", () => {
  it("blocks resume attach, resume download, and reopen for read-only referral scope", async () => {
    const applicant = {
      id: "app-1",
      provinceId: "prov-other",
      toJSON: () => ({ id: "app-1", resumeFileId: "file-1" }),
    };
    const applicantsService = {
      getById: vi.fn().mockResolvedValue(applicant),
      attachResume: vi.fn(),
      requestReopen: vi.fn(),
    } as any;
    const org = { canAccessProvince: vi.fn().mockResolvedValue(false) } as any;
    const bank = { canReadApplicant: vi.fn().mockResolvedValue(true) } as any;
    const files = { getReadyFileForLibrary: vi.fn() } as any;
    const controller = new ApplicantsController(applicantsService, org, bank, files);
    const req = { user: { id: "prov-dir", roles: ["PROVINCIAL_DIRECTOR"] } };

    // Read is allowed via referral
    await expect(controller.getApplicant("app-1", req)).resolves.toEqual({ id: "app-1", resumeFileId: "file-1" });
    // Mutating & private resume download are denied
    await expect(controller.attachResume("app-1", { fileId: "11111111-1111-4111-8111-111111111111" }, req)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.downloadResume("app-1", req, {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.requestReopen("app-1", req, { reason: "بازگشایی" })).rejects.toBeInstanceOf(ForbiddenException);
    expect(applicantsService.attachResume).not.toHaveBeenCalled();
    expect(applicantsService.requestReopen).not.toHaveBeenCalled();
  });
});

describe("ScientificAssignmentsController case supervisors authz (H-3)", () => {
  it("blocks unassigned SCIENTIFIC_SUPERVISOR from reading case supervisors", async () => {
    const assignments = {
      isSupervisorAssignedToCase: vi.fn().mockResolvedValue(false),
      getCaseSupervisors: vi.fn().mockResolvedValue([]),
    } as any;
    const controller = new ScientificAssignmentsController(assignments);

    await expect(
      controller.listCaseSupervisors("case-1", { user: { id: "sup-x", roles: ["SCIENTIFIC_SUPERVISOR"] } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(assignments.getCaseSupervisors).not.toHaveBeenCalled();

    assignments.isSupervisorAssignedToCase.mockResolvedValueOnce(true);
    await expect(
      controller.listCaseSupervisors("case-1", { user: { id: "sup-ok", roles: ["SCIENTIFIC_SUPERVISOR"] } }),
    ).resolves.toEqual([]);
  });
});

describe("Stale supervisorId revocation enforcement (H-10)", () => {
  it("blocks revoked supervisor from downloading unpublished magazine banner", async () => {
    const prisma = {
      magazineArticle: {
        findMany: vi.fn().mockResolvedValue([
          { authorId: "author-1", supervisorId: "revoked-sup", status: "PENDING_SCIENTIFIC" },
        ]),
      },
    } as any;
    const assignments = { isSupervisorAssignedToUser: vi.fn().mockResolvedValue(false) } as any;
    const service = new MagazineService(prisma, assignments);

    await expect(
      service.canUserDownloadBanner("banner-1", "revoked-sup", ["SCIENTIFIC_SUPERVISOR"]),
    ).resolves.toBe(false);
  });

  it("blocks revoked supervisor from accessing scenario execution and files", async () => {
    const prisma = {
      scenarioExecutionStage: {
        findMany: vi.fn().mockResolvedValue([
          { execution: { activistId: "act-1", supervisorId: "revoked-sup" } },
        ]),
      },
      scenarioExecution: {
        findUnique: vi.fn().mockResolvedValue({
          id: "ex-1",
          activistId: "act-1",
          supervisorId: "revoked-sup",
          stages: [],
        }),
      },
    } as any;
    const assignments = { isSupervisorAssignedToUser: vi.fn().mockResolvedValue(false) } as any;
    const files = { assertReadyForUse: vi.fn() } as any;
    const service = new ScenarioExecutionsService(prisma, assignments, files);

    await expect(
      service.canUserDownloadFile("f-1", "revoked-sup", ["SCIENTIFIC_SUPERVISOR"]),
    ).resolves.toBe(false);
    await expect(
      service.getById("ex-1", "revoked-sup", ["SCIENTIFIC_SUPERVISOR"]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe("ScenarioExecutionsService file readiness & concurrency (H-9, H-11)", () => {
  it("validates uploaded files via FilesService.assertReadyForUse before submitting stage (H-9)", async () => {
    const execution = {
      id: "ex-1",
      activistId: "act-1",
      supervisorId: "sup-1",
      status: "ACTIVE",
      scenario: { id: "sc-1", title: "سناریو", summary: "" },
      stages: [{ id: "st-1", stageType: "EXECUTIVE_PLANNING", status: "OPEN", version: 1, reviews: [] }],
    };
    const prisma = {
      scenarioExecution: { findUnique: vi.fn().mockResolvedValue(execution) },
      runInTransaction: vi.fn(),
    } as any;
    const assignments = {} as any;
    const files = {
      assertReadyForUse: vi.fn().mockRejectedValue(new ForbiddenException("quarantined")),
    } as any;
    const service = new ScenarioExecutionsService(prisma, assignments, files);

    await expect(
      service.submitStage("ex-1", "EXECUTIVE_PLANNING", "act-1", {
        fileId: "11111111-1111-4111-8111-111111111111",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(files.assertReadyForUse).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      "act-1",
      "document",
    );
    expect(prisma.runInTransaction).not.toHaveBeenCalled();
  });

  it("throws ConflictException on stale decision race in decideRequest (H-11)", async () => {
    const execution = {
      id: "ex-1",
      activistId: "act-1",
      supervisorId: null,
      status: "PENDING_APPROVAL",
      scenario: { id: "sc-1", title: "سناریو", summary: "" },
      stages: [],
    };
    const prisma = {
      scenarioExecution: {
        findUnique: vi.fn().mockResolvedValue(execution),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      runInTransaction: vi.fn(async (fn: () => Promise<unknown>) => fn()),
    } as any;
    const service = new ScenarioExecutionsService(prisma, {} as any, {} as any);

    await expect(
      service.decideRequest("ex-1", "track-1", { decision: "APPROVED" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
