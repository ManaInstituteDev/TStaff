import { ForbiddenException, Inject, Injectable, Optional } from "@nestjs/common";
import {
  provincialStageFollowUps,
  type ProvincialCoverage,
  type ProvincialPersonActivity,
} from "@tstaff/contracts";
import { ApplicantsService } from "../../applicants/application/applicants.service.js";
import { AuditService } from "../../audit/application/audit.service.js";
import { IdentityService } from "../../identity/application/identity.service.js";
import { ProvincialApplicantScope } from "../../applicants/application/provincial-applicant-scope.js";
import { ResearchService } from "../../research/application/research.service.js";
import { ChangeRequestsService } from "../../research/application/change-requests.service.js";
import { SupervisorWorkspaceService } from "../../research/application/supervisor-workspace.service.js";
import { AssignmentsService } from "../../assignments/application/assignments.service.js";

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
    private readonly identity: Pick<IdentityService, "getUsersByApplicantIds" | "getById" | "getStudyEvaluationForUser" | "getRecordedAccountDetails">,
    @Inject(ResearchService)
    private readonly research: Pick<ResearchService, "listCasesForResearchers">,
    @Inject(ChangeRequestsService)
    private readonly changes: Pick<ChangeRequestsService, "list">,
    @Inject(AssignmentsService)
    private readonly assignments: Pick<AssignmentsService, "getSupervisorsForUser">,
    @Optional() @Inject(SupervisorWorkspaceService)
    private readonly workspace?: Pick<SupervisorWorkspaceService, "getResearcherScores">,
  ) {}

  async list(managerId: string) {
    return this.scope.list(managerId);
  }

  async directory(managerId: string) {
    const applicants = await this.list(managerId);
    const users = await this.identity.getUsersByApplicantIds(
      applicants.filter(({ status }) => status === "APPROVED").map(({ id }) => id),
    );
    const byApplicant = new Map(users.map((user) => [user.applicantId, user]));
    const scores = new Map((await this.workspace?.getResearcherScores(users.filter(({ stage }) => stage === "INTERN").map(({ id }) => id)) ?? []).map((score) => [score.userId, score.score]));
    const cases = await this.research.listCasesForResearchers(users.map(({ id }) => id));
    return Promise.all(applicants.map(async (applicant) => {
      const user = byApplicant.get(applicant.id);
      const [profile, evaluation, assignments] = user ? await Promise.all([
        this.identity.getRecordedAccountDetails(user.id),
        this.identity.getStudyEvaluationForUser(user.id),
        this.assignments.getSupervisorsForUser(user.id),
      ]) : [null, null, []];
      return {
        ...applicant.toJSON(),
        city: profile?.city ?? applicant.city,
        avatarUrl: user?.avatarUrl ?? null,
        scientificSupervisorName: assignments.find(({ isPrimary, revokedAt }) => isPrimary && !revokedAt)?.supervisorName ?? null,
        apprenticeshipStartedAt: user?.createdAt.toISOString() ?? null,
        apprenticeshipScore: evaluation?.score ?? null,
        researcherScore: user?.stage === "INTERN" ? scores.get(user.id) ?? null : null,
        accountStage: user?.stage ?? null,
        cases: user ? cases.filter((item) => item.researcherId === user.id).map((item) => {
          const { id, code, title, status, stages } = item.toJSON();
          return { id, code, title, status, stages: stages.map(({ stageType, status }) => ({ stageType, status })) };
        }) : [],
      };
    }));
  }

  async requests(managerId: string) {
    const applicants = await this.list(managerId);
    const users = await this.identity.getUsersByApplicantIds(
      applicants.filter(({ status }) => status === "APPROVED").map(({ id }) => id),
    );
    const byApplicant = new Map(applicants.map((applicant) => [applicant.id, applicant]));
    const cases = await this.research.listCasesForResearchers(users.map(({ id }) => id));
    const groups = await Promise.all(users.map(async (user) => {
      const applicant = byApplicant.get(user.applicantId ?? "");
      if (!applicant) return [];
      const requests = await this.userRequests(user.id, cases.filter((item) => item.researcherId === user.id));
      return requests.map((request) => ({ ...request, applicantId: applicant.id, fullName: applicant.fullName }));
    }));
    return groups.flat().sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  private async userRequests(userId: string, cases: Awaited<ReturnType<ResearchService["listCasesForResearchers"]>>) {
    const [evaluation, requests] = await Promise.all([
      this.identity.getStudyEvaluationForUser(userId),
      Promise.all(cases.map(async (item) => (await this.changes.list(item.id, userId)).map((request) => ({
        id: request.id,
        title: `درخواست بازگشایی مرحله · ${item.title}`,
        status: request.status,
        createdAt: request.createdAt,
      })))),
    ]);
    return [
      ...(evaluation ? [{
        id: evaluation.id,
        title: "درخواست ارزیابی مطالعه و ارتقا",
        status: evaluation.status,
        createdAt: evaluation.createdAt.toISOString(),
      }] : []),
      ...requests.flat(),
      ...cases.flatMap((item) => provincialStageFollowUps(item.toJSON())),
    ];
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

    const [events, [user], supervisor] = await Promise.all([
      this.audit.queryEvents({
        aggregateType: "Applicant",
        aggregateId: applicantId,
        limit: 100,
      }),
      this.identity.getUsersByApplicantIds(
        applicant.status === "APPROVED" ? [applicantId] : [],
      ),
      applicant.initialSupervisorId ? this.identity.getById(applicant.initialSupervisorId) : null,
    ]);
    const cases = await this.research.listCasesForResearchers(
      user ? [user.id] : [],
    );
    const researcherScore = user?.stage === "INTERN"
      ? (await this.workspace?.getResearcherScores([user.id]))?.[0]?.score ?? null
      : null;
    const activity: ProvincialPersonActivity = {
      supervisorName: supervisor?.fullName ?? null,
      requests: user ? await this.userRequests(user.id, cases) : [],
      admission: events.map(({ action, createdAt }) => ({
        action,
        occurredAt: createdAt.toISOString(),
      })),
      account: user ? { stage: user.stage, isActive: user.isActive,
        city: (await this.identity.getRecordedAccountDetails(user.id))?.city ?? applicant.city,
        researcherScore,
      } : null,
      research: await Promise.all(cases.map(async (item) => {
        const { id, code, title, subject, status, updatedAt, version, stages } = item.toJSON();
        const history = await this.audit.queryEvents({ aggregateType: "ResearchCase", aggregateId: id, limit: 50 });
        return {
          id, title, status, updatedAt,
          stages: stages.map(({ stageType, status }) => ({ stageType, status })),
          snapshot: {
            id, code, title, subject, status, version,
            stages: stages.map(({ id, stageType, status, version }) => ({ id, stageType, status, version })),
          },
          history: history.map(({ action, createdAt }) => ({ action, occurredAt: createdAt.toISOString() })),
        };
      })),
    };
    return { applicant: applicant.toJSON(), activity };
  }
}
