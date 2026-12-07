import { Inject, Injectable } from "@nestjs/common";
import { provincialStageFollowUps, summarizePendingWork, type TrackingWorklistPerson } from "@tstaff/contracts";
import { ApplicantsService } from "../../applicants/application/applicants.service.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { OrganizationService } from "../../organization/application/organization.service.js";
import { ResearchService } from "../../research/application/research.service.js";
import { ChangeRequestsService } from "../../research/application/change-requests.service.js";

@Injectable()
export class TrackingWorklistService {
  constructor(
    @Inject(ApplicantsService) private readonly applicants: ApplicantsService,
    @Inject(AssignmentsService) private readonly assignments: AssignmentsService,
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(OrganizationService) private readonly organization: OrganizationService,
    @Inject(ResearchService) private readonly research: ResearchService,
    @Inject(ChangeRequestsService) private readonly changeRequests: ChangeRequestsService,
  ) {}

  async list(overdueAsOf?: number): Promise<TrackingWorklistPerson[]> {
    const [users, applicants, cases] = await Promise.all([
      this.identity.getDirectoryUsers(), this.applicants.list(), this.research.listCases(),
    ]);
    const names = new Map(users.map(({ id, fullName }) => [id, fullName]));
    const casesByUser = new Map<string, typeof cases>();
    for (const item of cases) {
      if (!item.researcherId) continue;
      const owned = casesByUser.get(item.researcherId) ?? [];
      owned.push(item);
      casesByUser.set(item.researcherId, owned);
    }
    const accounts = await Promise.all(users.map(async (user): Promise<TrackingWorklistPerson> => {
      const { id, fullName, phoneNumber, role } = user;
      const base = { id, fullName, phoneNumber, role, kind: "account" as const };
      if (role !== "INTERN" && role !== "APPRENTICE") {
        return { ...base, scientificManager: null, provincialManager: null, pendingCount: 0, oldestPendingAt: null };
      }
      const owned = casesByUser.get(id) ?? [];
      const [supervisors, provincial, evaluation, reopenRequests] = await Promise.all([
        this.assignments.getSupervisorsForUser(id),
        this.organization.getProvincialManagerAssignment(id),
        this.identity.getStudyEvaluationForUser(id),
        Promise.all(owned.map((item) => this.changeRequests.list(item.id, id))),
      ]);
      const pending = [
        ...owned.flatMap((item) => provincialStageFollowUps(item.toJSON()).filter(({ status }) => overdueAsOf === undefined || status === "SUBMITTED").map(({ createdAt }) => createdAt)),
        ...reopenRequests.flat().filter(({ status }) => status === "PENDING").map(({ createdAt }) => createdAt),
        ...(evaluation?.status === "PENDING" ? [evaluation.createdAt.toISOString()] : []),
      ];
      return {
        ...base,
        scientificManager: supervisors.find(({ isPrimary }) => isPrimary)?.supervisorName ?? null,
        provincialManager: provincial?.managerName ?? null,
        ...summarizePendingWork(pending, overdueAsOf),
        cases: owned.map((item) => {
          const { id, code, title, status, stages } = item.toJSON();
          return { id, code, title, status, stages: stages.map(({ stageType, status }) => ({ stageType, status })) };
        }),
      };
    }));
    return [...accounts, ...applicants.filter(({ status }) => status !== "APPROVED").map((applicant) => {
      const { id, fullName, phoneNumber, status, initialSupervisorId, createdById, createdAt, updatedAt } = applicant;
      const pending = ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED", "APPROVED_PENDING_ASSIGNMENT"].includes(status);
      return {
        id, fullName, phoneNumber, kind: "applicant" as const, role: null,
        scientificManager: names.get(initialSupervisorId ?? "") ?? null,
        provincialManager: names.get(createdById ?? "") ?? null,
        ...summarizePendingWork(pending ? [(overdueAsOf === undefined ? createdAt : updatedAt).toISOString()] : [], overdueAsOf),
      };
    })].filter((row) => overdueAsOf === undefined || row.pendingCount > 0);
  }
}
