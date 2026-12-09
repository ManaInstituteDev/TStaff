import { describe, expect, it, vi } from "vitest";
import { ProvincialPeopleService } from "./provincial-people.service.js";
import { ProvincialApplicantScope } from "../../applicants/application/provincial-applicant-scope.js";

describe("Provincial people and coverage (FR-026, AT-09, AT-15)", () => {
  function setup() {
    const own = {
      id: "own",
      createdById: "manager",
      provinceId: "province",
      status: "APPROVED",
    };
    const reviewing = {
      id: "reviewing",
      createdById: "manager",
      provinceId: "province",
      status: "IN_REVIEW",
    };
    const other = { ...own, id: "other", createdById: "other-manager" };
    const applicants = {
      list: vi.fn().mockResolvedValue([own, reviewing, other]),
      getById: vi.fn().mockResolvedValue(other),
    };
    const organization = {
      provinceIds: vi.fn().mockResolvedValue(["province"]),
    };
    const audit = {
      findAggregateIdsByAction: vi.fn().mockResolvedValue(["own", "reviewing"]),
      queryEvents: vi.fn(),
    };
    const identity = {
      getUsersByApplicantIds: vi.fn().mockResolvedValue([{ id: "member", applicantId: "own" }]),
      getById: vi.fn(),
      getStudyEvaluationForUser: vi.fn(),
      getRecordedAccountDetails: vi.fn(),
    };
    const research = {
      listCasesForResearchers: vi
        .fn()
        .mockResolvedValue([{ status: "ACTIVE" }, { status: "COMPLETED" }]),
    };
    const resourceBank = { canReadApplicant: vi.fn().mockResolvedValue(false) };
    const scope = new ProvincialApplicantScope(
      applicants,
      organization,
      resourceBank,
    );
    const changes = { list: vi.fn() };
    const assignments = { getSupervisorsForUser: vi.fn().mockResolvedValue([]) };
    const service = new ProvincialPeopleService(
      applicants,
      scope,
      audit,
      identity,
      research,
      changes,
      assignments,
    );
    return { service, applicants, audit, identity, research, changes, scope, resourceBank, own, assignments };
  }

  it("returns current city, photo and apprenticeship data for scoped accounts (AT-15, AT-24)", async () => {
    const { service, applicants, identity, research, own, assignments } = setup();
    applicants.list.mockResolvedValue([{ ...own, city: "ساوه", initialSupervisorId: "supervisor", toJSON: () => ({ id: own.id }) }]);
    assignments.getSupervisorsForUser.mockResolvedValue([
      { isPrimary: true, revokedAt: new Date(), supervisorName: "مدیر قبلی" },
      { isPrimary: true, revokedAt: null, supervisorName: "مدیر نمونه" },
    ]);
    identity.getUsersByApplicantIds.mockResolvedValue([{
      id: "member", applicantId: "own", stage: "APPRENTICE",
      avatarUrl: "data:image/jpeg;base64,AAAA", createdAt: new Date("2026-11-02T00:00:00Z"),
    }]);
    identity.getRecordedAccountDetails.mockResolvedValue({ city: "اراک" });
    identity.getStudyEvaluationForUser.mockResolvedValue({ score: 0 });
    research.listCasesForResearchers.mockResolvedValue([]);
    await expect(service.directory("manager")).resolves.toMatchObject([{
      id: "own", city: "اراک", accountStage: "APPRENTICE",
      avatarUrl: "data:image/jpeg;base64,AAAA",
      apprenticeshipStartedAt: "2026-11-02T00:00:00.000Z", apprenticeshipScore: 0,
      scientificSupervisorName: "مدیر نمونه",
    }]);
  });

  it("counts a submitted file after approval and only counts current reviews in the review KPI", async () => {
    const { service, applicants, audit, research } = setup();
    await expect(service.coverage("manager")).resolves.toEqual({
      registeredPeople: 2,
      submittedPeople: 2,
      reviewingPeople: 1,
      activeResearchCases: 1,
    });
    expect(applicants.list).toHaveBeenCalledWith({ createdById: "manager" });
    expect(audit.findAggregateIdsByAction).toHaveBeenCalledWith(
      "Applicant",
      "APPLICANT_SUBMITTED_FOR_REVIEW",
      ["own", "reviewing"],
    );
    expect(research.listCasesForResearchers).toHaveBeenCalledWith(["member"]);
  });

  it("keeps a cross-province referral visible to its creator only while access is active", async () => {
    const { scope, own, resourceBank } = setup();
    const referred = { ...own, provinceId: "other-province" };
    await expect(scope.canRead("manager", referred)).resolves.toBe(false);
    resourceBank.canReadApplicant.mockResolvedValueOnce(true);
    await expect(scope.canRead("manager", referred)).resolves.toBe(true);
    await expect(scope.canRead("another-manager", referred)).resolves.toBe(
      false,
    );
  });

  it("rejects opening another manager's applicant even in the same province", async () => {
    const { service, audit } = setup();
    await expect(service.person("manager", "other")).rejects.toMatchObject({
      status: 403,
    });
    expect(audit.queryEvents).not.toHaveBeenCalled();
  });

  it("only reports requests for accounts linked to the manager's scoped applicants (AT-15)", async () => {
    const { service, identity, research, changes } = setup();
    identity.getUsersByApplicantIds.mockResolvedValueOnce([
      { id: "member", applicantId: "own" },
      { id: "unrelated", applicantId: "other" },
    ]);
    research.listCasesForResearchers.mockResolvedValueOnce([
      {
        id: "case", researcherId: "member", title: "پژوهش",
        toJSON: () => ({
          title: "پژوهش", status: "ACTIVE", updatedAt: "2026-12-04",
          stages: [{ id: "stage", stageType: "SOURCES", status: "SUBMITTED" }],
        }),
      },
      { id: "other-case", researcherId: "unrelated", title: "پژوهش دیگر" },
    ]);
    changes.list.mockResolvedValueOnce([{ id: "request", status: "APPROVED", createdAt: "2026-12-05" }]);
    await expect(service.requests("manager")).resolves.toEqual([
      expect.objectContaining({ id: "request", applicantId: "own", status: "APPROVED" }),
      expect.objectContaining({ id: "stage", applicantId: "own", status: "SUBMITTED" }),
    ]);
    expect(identity.getUsersByApplicantIds).toHaveBeenCalledWith(["own"]);
    expect(changes.list.mock.calls).toEqual([["case", "member"]]);
  });
});
