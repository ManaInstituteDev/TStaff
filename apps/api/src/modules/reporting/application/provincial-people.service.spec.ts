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
      getUsersByApplicantIds: vi.fn().mockResolvedValue([{ id: "member" }]),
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
    const service = new ProvincialPeopleService(
      applicants,
      scope,
      audit,
      identity,
      research,
    );
    return { service, applicants, audit, research, scope, resourceBank, own };
  }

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
});
