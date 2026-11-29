import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type {
  ProvincialCoverage,
  ProvincialPersonActivity,
} from "@tstaff/contracts";
import { ApplicantsService } from "../../applicants/application/applicants.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { ProvincialApplicantScope } from "../../applicants/application/provincial-applicant-scope.js";
import { ResearchService } from "../../research/application/research.service.js";

@Injectable()
export class ProvincialPeopleService {
  constructor(
    @Inject(ApplicantsService)
    private readonly applicants: Pick<ApplicantsService, "getById">,
    @Inject(ProvincialApplicantScope)
    private readonly scope: Pick<ProvincialApplicantScope, "list" | "canRead">,
    @Inject(AuditService)
    private readonly audit: Pick<
      AuditService,
      "findAggregateIdsByAction" | "queryEvents"
    >,
    @Inject(IdentityService)
    private readonly identity: Pick<IdentityService, "getUsersByApplicantIds">,
    @Inject(ResearchService)
    private readonly research: Pick<ResearchService, "listCasesForResearchers">,
  ) {}

  async list(managerId: string) {
    return this.scope.list(managerId);
  }

  async coverage(managerId: string): Promise<ProvincialCoverage> {
    const applicants = await this.list(managerId);
    const [submitted, users] = await Promise.all([
      this.audit.findAggregateIdsByAction(
        "Applicant",
        "APPLICANT_SUBMITTED_FOR_REVIEW",
        applicants.map(({ id }) => id),
      ),
      this.identity.getUsersByApplicantIds(
        applicants
          .filter(({ status }) => status === "APPROVED")
          .map(({ id }) => id),
      ),
    ]);
    const cases = await this.research.listCasesForResearchers(
      users.map(({ id }) => id),
    );
    return {
      registeredPeople: applicants.length,
      submittedPeople: submitted.length,
      reviewingPeople: applicants.filter(({ status }) => status === "IN_REVIEW")
        .length,
      activeResearchCases: cases.filter(
        ({ status }) => status !== "COMPLETED" && status !== "ARCHIVED",
      ).length,
    };
  }

  async person(managerId: string, applicantId: string) {
    const applicant = await this.applicants.getById(applicantId);
    if (!(await this.scope.canRead(managerId, applicant))) {
      throw new ForbiddenException(
        "دسترسی به این پرونده در صفحه افراد مجاز نیست",
      );
    }

    const [events, [user]] = await Promise.all([
      this.audit.queryEvents({
        aggregateType: "Applicant",
        aggregateId: applicantId,
        limit: 100,
      }),
      this.identity.getUsersByApplicantIds(
        applicant.status === "APPROVED" ? [applicantId] : [],
      ),
    ]);
    const cases = await this.research.listCasesForResearchers(
      user ? [user.id] : [],
    );
    const activity: ProvincialPersonActivity = {
      admission: events.map(({ action, createdAt }) => ({
        action,
        occurredAt: createdAt.toISOString(),
      })),
      account: user ? { stage: user.stage, isActive: user.isActive } : null,
      research: cases.map((item) => {
        const { id, title, status, updatedAt } = item.toJSON();
        return { id, title, status, updatedAt };
      }),
    };
    return { applicant: applicant.toJSON(), activity };
  }
}
