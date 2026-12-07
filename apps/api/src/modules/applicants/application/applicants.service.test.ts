import { beforeEach, describe, expect, it } from "vitest";
import type { CreateApplicantDto } from "@tstaff/contracts";
import { Applicant } from "../domain/applicant.entity.js";
import {
  ApplicantAllocationConflictError,
  ApplicantAlreadyExistsError,
  InvalidInitialSupervisorError,
  InvalidInitialProvincialManagerError,
} from "../domain/applicant-errors.js";
import type { ApplicantRepositoryPort } from "./ports/applicant.repository.port.js";
import { ApplicantsService } from "./applicants.service.js";

const SUPERVISOR = "22222222-2222-2222-2222-222222222222";
const TRACKING = "33333333-3333-3333-3333-333333333333";
const PROVINCE = "11111111-1111-1111-1111-111111111111";

class InMemoryApplicantRepository implements ApplicantRepositoryPort {
  private readonly applicants = new Map<string, Applicant>();
  async findById(id: string) {
    return this.applicants.get(id) ?? null;
  }
  async findByPhoneNumber(phone: string) {
    return (
      [...this.applicants.values()].find(
        (item) => item.phoneNumber === phone,
      ) ?? null
    );
  }
  async findByNationalId(nationalId: string) {
    return (
      [...this.applicants.values()].find(
        (item) => item.nationalId === nationalId,
      ) ?? null
    );
  }
  async save(applicant: Applicant) {
    this.applicants.set(applicant.id, applicant);
  }
  async findAll(filter?: { provinceId?: string; status?: string }) {
    return [...this.applicants.values()].filter(
      (item) =>
        (!filter?.provinceId || item.provinceId === filter.provinceId) &&
        (!filter?.status || item.status === filter.status),
    );
  }
  async findPendingAllocationQueue() {
    return [...this.applicants.values()].filter(
      (item) => item.status === "APPROVED_PENDING_ASSIGNMENT" && !item.initialSupervisorId,
    );
  }
  async assignInitialSupervisor(
    id: string,
    supervisorId: string,
    assignedById: string,
    assignedAt: Date,
  ) {
    const item = this.applicants.get(id);
    if (!item || item.status !== "APPROVED_PENDING_ASSIGNMENT" || item.initialSupervisorId)
      return false;
    this.applicants.set(
      id,
      Applicant.reconstitute({
        ...item.toJSON(),
        status: "APPROVED",
        initialSupervisorId: supervisorId,
        initialSupervisorAssignedById: assignedById,
        initialSupervisorAssignedAt: assignedAt,
        updatedAt: new Date(),
      }),
    );
    return true;
  }
}

describe("Applicant allocation and admission (FR-001, FR-002, FR-056, AT-01, AT-28)", () => {
  let repo: InMemoryApplicantRepository;
  let service: ApplicantsService;
  let approvedHookCalls: Array<Record<string, unknown>>;
  const dto: CreateApplicantDto = {
    fullName: "سارا احمدی",
    nationalId: "0987654321",
    phoneNumber: "09124445566",
    age: 24,
    provinceId: PROVINCE,
    education: "کارشناسی ارشد",
    fieldOfStudy: "جامعه‌شناسی",
  };
  const createApprovedApplicant = async () => {
    const applicant = await service.createDraft(dto, "provincial-user");
    await service.submitForReview(applicant.id, TRACKING);
    await service.reviewDecision(applicant.id, { decision: "APPROVED" }, TRACKING);
    return applicant;
  };

  beforeEach(() => {
    repo = new InMemoryApplicantRepository();
    approvedHookCalls = [];
    service = new ApplicantsService(
      repo,
      {
        async onApplicantApproved(data) {
          approvedHookCalls.push(data);
        },
      },
      {
        isScientificSupervisor: async (id: string) => id === SUPERVISOR,
      } as never,
    );
  });

  it("creates a userless applicant and blocks allocation before scientific admission (D-11, FR-001, AT-01)", async () => {
    const applicant = await service.createDraft(dto, "provincial-user");
    expect(applicant.initialSupervisorId).toBeNull();
    expect(await service.getPendingAllocationQueue()).toHaveLength(0);
    await expect(service.assignInitialSupervisor(applicant.id, SUPERVISOR, TRACKING)).rejects.toBeInstanceOf(ApplicantAllocationConflictError);
    await expect(service.submitForReview(applicant.id, TRACKING)).resolves.toMatchObject({ status: "IN_REVIEW" });
    expect(approvedHookCalls).toHaveLength(0);
  });

  it("accepts exactly one valid initial allocation after scientific approval (FR-063, AT-01)", async () => {
    const applicant = await createApprovedApplicant();
    expect(await service.getPendingAllocationQueue()).toHaveLength(1);
    const results = await Promise.allSettled([
      service.assignInitialSupervisor(applicant.id, SUPERVISOR, TRACKING),
      service.assignInitialSupervisor(applicant.id, SUPERVISOR, TRACKING),
    ]);
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((item) => item.status === "rejected" && item.reason instanceof ApplicantAllocationConflictError)).toHaveLength(1);
    expect(approvedHookCalls).toHaveLength(1);
    expect(await service.getPendingAllocationQueue()).toHaveLength(0);
  });

  it("does not allocate to an inactive or non-supervisor account (AT-01)", async () => {
    const applicant = await createApprovedApplicant();
    await expect(service.assignInitialSupervisor(applicant.id, "invalid-manager", TRACKING)).rejects.toBeInstanceOf(InvalidInitialSupervisorError);
    expect((await service.getById(applicant.id)).initialSupervisorId).toBeNull();
  });

  it("retains selected study documents until assignment creates the account (FR-001, FR-002, AT-01)", async () => {
    const draft = await service.createDraft(dto, "provincial-user");
    await service.submitForReview(draft.id, TRACKING);
    const studyDocumentIds = ["44444444-4444-4444-8444-444444444444"];
    const accepted = await service.reviewDecision(draft.id, { decision: "APPROVED", studyDocumentIds }, TRACKING);
    expect(accepted.status).toBe("APPROVED_PENDING_ASSIGNMENT");
    expect(approvedHookCalls).toHaveLength(0);

    const allocated = await service.assignInitialSupervisor(draft.id, SUPERVISOR, TRACKING);
    expect(allocated.status).toBe("APPROVED");
    expect(approvedHookCalls).toEqual([expect.objectContaining({
      initialSupervisorId: SUPERVISOR, assignedById: TRACKING,
      createdById: "provincial-user", provinceId: PROVINCE, studyDocumentIds,
    })]);
  });

  it("blocks approval when the applicant has no registering manager (FR-001, AT-01)", async () => {
    const draft = await service.createDraft(dto);
    await service.submitForReview(draft.id, TRACKING);
    await expect(service.reviewDecision(draft.id, { decision: "APPROVED" }, TRACKING))
      .rejects.toBeInstanceOf(InvalidInitialProvincialManagerError);
    expect(approvedHookCalls).toHaveLength(0);
  });

  it("archives a rejected applicant without an account and allows review after reopen (FR-033, AT-01)", async () => {
    const draft = await service.createDraft(dto, "provincial-user");
    await service.submitForReview(draft.id, TRACKING);
    const rejected = await service.reviewDecision(draft.id, { decision: "REJECTED", reason: "ارزیابی علمی" }, TRACKING);
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.archivedAt).toBeInstanceOf(Date);
    expect(approvedHookCalls).toHaveLength(0);
    await service.requestReopen(draft.id, "درخواست بررسی دوباره", "provincial-user");
    await expect(service.submitForReview(draft.id, TRACKING)).resolves.toMatchObject({ status: "IN_REVIEW" });
  });

  it("rejects duplicate active applicants by phone or national ID (FR-001)", async () => {
    await service.createDraft(dto);
    await expect(
      service.createDraft({ ...dto, phoneNumber: "09120000000" }),
    ).rejects.toBeInstanceOf(ApplicantAlreadyExistsError);
    await expect(
      service.createDraft({ ...dto, nationalId: "1112223334" }),
    ).rejects.toBeInstanceOf(ApplicantAlreadyExistsError);
  });

  it("keeps age as a positive integer (D-01, FR-056, AT-28)", async () => {
    await expect(service.createDraft({ ...dto, age: 24.5 })).rejects.toThrow();
  });
});
