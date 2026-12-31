import type {
  ResearchCaseSnapshot,
  SupervisorWorkspaceUser,
} from "@tstaff/contracts";
import { describe, expect, it } from "vitest";
import type { ApplicantItem } from "../../shared/types.js";
import {
  paginateDashboardRows,
  summarizeScientificDashboard,
} from "./scientific-dashboard.js";

const pendingAt = "2026-11-20T08:30:00Z";
const user: SupervisorWorkspaceUser = {
  id: "assigned/user",
  fullName: "کارورز نمونه",
  phoneNumber: "09120000000",
  stage: "INTERN",
  cases: [],
  pendingCount: 2,
  oldestPendingAt: pendingAt,
  pendingStudyEvaluationId: null,
  changeRequests: [],
  canCreateResearch: true,
};
const applicant: ApplicantItem = {
  id: "applicant/one",
  fullName: "متقاضی نمونه",
  phoneNumber: "09120000001",
  nationalId: "0000000000",
  age: 24,
  provinceId: "province",
  fieldOfStudy: "پژوهش",
  status: "IN_REVIEW",
  initialSupervisorId: "supervisor",
  createdAt: pendingAt,
};

describe("dashboard queue pagination", () => {
  it("pages through rows and clamps a stale page when the result count shrinks", () => {
    const rows = Array.from({ length: 23 }, (_, index) => index + 1);
    expect(paginateDashboardRows(rows, 2)).toMatchObject({
      page: 2,
      totalPages: 3,
      rows: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    });
    expect(paginateDashboardRows(rows.slice(0, 4), 3)).toMatchObject({
      page: 1,
      totalPages: 1,
      rows: [1, 2, 3, 4],
    });
  });
});

describe("کاربرد کارتابل و آمار مدیر علمی (FR-027, FR-048, AT-24, AT-40)", () => {
  it("links research and study follow-ups without including admission files", () => {
    const data = summarizeScientificDashboard(
      [user, { ...user, id: "no-action", pendingCount: 0 }],
      [
        applicant,
        { ...applicant, id: "foreign", initialSupervisorId: "other" },
        { ...applicant, id: "approved", status: "APPROVED" },
      ],
    );

    expect(
      data.rows.map(({ to, count, date }) => ({ to, count, date })),
    ).toEqual([
      { to: "/supervision/users/assigned%2Fuser", count: 2, date: pendingAt },
    ]);
    expect(data.groups.map(({ total, pending }) => [total, pending])).toEqual([
      [2, 1],
      [0, 0],
    ]);
  });

  it("opens the submitted stage rather than the member profile (FR-027, AT-24)", () => {
    const data = summarizeScientificDashboard([{ ...user, cases: [{
      id: "pending-case", code: "R-1", title: "پژوهش", status: "IN_PROGRESS",
      canReview: true, stages: [{ stageType: "SCENARIO", status: "SUBMITTED" }],
    }] }], []);
    expect(data.rows[0]).toMatchObject({
      to: "/projects/pending-case/stages/SCENARIO?researcherId=assigned%2Fuser",
      reviewStage: "SCENARIO",
    });
  });

  it("keeps follow-up on the assigned user's profile if the submitted stage is read-only (FR-045, FR-048, AT-39, AT-40)", () => {
    const data = summarizeScientificDashboard([{ ...user, cases: [{
      id: "read-only", code: "R-2", title: "پژوهش", status: "IN_PROGRESS",
      canReview: false, stages: [{ stageType: "SCENARIO", status: "SUBMITTED" }],
    }] }], []);
    expect(data.rows[0]?.to).toBe("/supervision/users/assigned%2Fuser");
    expect(data.rows[0]?.reviewStage).toBeUndefined();
    expect(data.researchTotal).toBe(0);
  });

  it("counts each authorized research case once and represents an empty dashboard", () => {
    const project: ResearchCaseSnapshot = {
      id: "research",
      code: "R-1",
      title: "پژوهش",
      subject: "موضوع",
      status: "IN_PROGRESS",
      version: 1,
      canReview: true,
      stages: [
        {
          id: "sources",
          stageType: "SOURCES",
          status: "SUBMITTED",
          version: 1,
        },
      ],
    };
    const explanationProject: ResearchCaseSnapshot = {
      ...project,
      id: "explanation",
      stages: [
        { id: "sources", stageType: "SOURCES", status: "APPROVED", version: 1 },
        {
          id: "explanation",
          stageType: "EXPLANATION",
          status: "SUBMITTED",
          version: 1,
        },
      ],
    };
    const scenarioProject: ResearchCaseSnapshot = {
      ...project,
      id: "scenario",
      stages: [
        { id: "sources", stageType: "SOURCES", status: "APPROVED", version: 1 },
        {
          id: "explanation",
          stageType: "EXPLANATION",
          status: "APPROVED",
          version: 1,
        },
        {
          id: "prescription",
          stageType: "PRESCRIPTION",
          status: "APPROVED",
          version: 1,
        },
        {
          id: "scenario",
          stageType: "SCENARIO",
          status: "IN_PROGRESS",
          version: 1,
        },
      ],
    };
    const data = summarizeScientificDashboard(
      [
        {
          ...user,
          cases: [
            project,
            explanationProject,
            scenarioProject,
            { ...project, id: "completed", status: "COMPLETED" },
            { ...project, id: "suspended", status: "SUSPENDED" },
            { ...project, id: "archived", status: "ARCHIVED" },
          ],
        },
        {
          ...user,
          id: "historic",
          canCreateResearch: false,
          cases: [project, { ...project, id: "read-only", canReview: false }],
        },
      ],
      [],
    );

    expect(data.research.map(({ count }) => count)).toEqual([1, 1, 0, 1]);
    expect(data.researchTotal).toBe(3);
    const empty = summarizeScientificDashboard([], []);
    expect(empty.rows).toEqual([]);
    expect(empty.researchTotal).toBe(0);
  });
});
